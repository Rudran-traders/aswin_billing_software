import React, { useState, useEffect, useRef } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { supabase, type Product, type Partner } from '@/lib/supabase';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, Plus, Trash2, Printer } from 'lucide-react';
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

export default function Billing() {
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Partner[]>([]);
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [lastInvoiceData, setLastInvoiceData] = useState<any>(null); // for printing
  const [paymentMode, setPaymentMode] = useState('Cash');
  const [customerPhone, setCustomerPhone] = useState('');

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

    // RLS ensures only the user's data is fetched, but we explicitly match it.
    const [prodRes, custRes] = await Promise.all([
      supabase.from('products').select('*').order('name', { ascending: true }),
      supabase.from('partners').select('*').eq('type', 'Customer')
    ]);

    if (prodRes.data) setProducts(prodRes.data);
    if (custRes.data) setCustomers(custRes.data);
  }

  const invoiceTotals = watchedItems.reduce((acc, item) => {
    const product = products.find(p => p.id === item.product_id);
    const qty = Number(item.qty) || 0;
    const price = Number(item.unit_price) || 0;

    const taxable = qty * price;
    const gstRate = product?.gst_rate || 0;
    const gstAmt = taxable * (gstRate / 100);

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

  const handleCreateCustomer = async (name: string) => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    const newCustomer = {
      user_id: user?.id,
      name,
      type: 'Customer',
    };

    const { data, error } = await supabase.from('partners').insert(newCustomer).select().single();
    if (error) {
      console.error(error);
      alert('Error creating customer: ' + error.message);
    } else if (data) {
      await fetchData();
      setValue('customer_id', data.id);
    }
    setLoading(false);
  }

  const handleCustomerChange = (val: string) => {
    if (val === 'CREATE_NEW') {
      const name = prompt("Enter new customer name:");
      if (name && name.trim()) {
        handleCreateCustomer(name.trim());
      }
    } else {
      setValue('customer_id', val);
      const cust = customers.find(c => c.id === val);
      if (cust && cust.phone) {
        setCustomerPhone(cust.phone);
      } else {
        setCustomerPhone('');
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

      // Calculate totals for invoice
      let totalTaxable = 0;
      let totalGst = 0;

      const itemsWithTax = data.items.map(item => {
        const product = products.find(p => p.id === item.product_id);
        if (!product) throw new Error("Invalid product");

        if (item.qty > product.current_stock) {
          throw new Error(`Cannot sell ${item.qty} ${product.unit} of ${product.name}. Only ${product.current_stock} ${product.unit} available in stock.`);
        }

        const taxable = item.qty * item.unit_price;
        const gstAmt = taxable * (product.gst_rate / 100);

        totalTaxable += taxable;
        totalGst += gstAmt;

        return { item, product, taxable, gstAmt };
      });

      // 1. Create Invoice
      const { data: newInvoice, error: invError } = await supabase.from('invoices').insert({
        user_id: user.id,
        customer_id: data.customer_id,
        total_taxable: totalTaxable,
        total_gst: totalGst,
        total_amount: totalTaxable + totalGst
      }).select().single();

      if (invError) throw invError;

      // 2. Create Stock Ledger Entries
      const inserts = itemsWithTax.map(({ item, product, taxable, gstAmt }) => ({
        user_id: user.id,
        product_id: item.product_id,
        partner_id: data.customer_id,
        invoice_id: newInvoice.id,
        qty: item.qty,
        type: 'OUT',
        vehicle_no: "",
        unit_price: item.unit_price,
        total_taxable: taxable,
        total_gst: gstAmt
      }));

      const { error: stockError } = await supabase.from('stock_ledger').insert(inserts);

      if (stockError) throw stockError;

      // Formatting data for Print View matching the InvoicePrint expectations
      const customer = customers.find(c => c.id === data.customer_id);

      if (customer && customerPhone && customer.phone !== customerPhone) {
        await supabase.from('partners').update({ phone: customerPhone }).eq('id', customer.id);
        customer.phone = customerPhone;
      }
      const printItems = itemsWithTax.map(({ item, product, taxable, gstAmt }) => ({
        qty: item.qty,
        unit_price: item.unit_price,
        total_taxable: taxable,
        total_gst: gstAmt,
        products: {
          name: product.name,
          hsn_code: product.hsn_code,
          unit: product.unit
        }
      }));

      setLastInvoiceData({
        invoice: newInvoice,
        customer: customer,
        items: printItems,
        paymentMode: paymentMode
      });

      setSuccessMsg('Invoice generated successfully!');
      reset({
        customer_id: '',
        items: [{ product_id: '', unit: 'nos', qty: 0, unit_price: 0 }]
      });

    } catch (err: any) {
      alert('Error generating invoice: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = () => {
    const originalTitle = document.title;
    document.title = `Sales_Bill_INV-${lastInvoiceData?.invoice?.invoice_no || 'New'}`;
    window.print();
    document.title = originalTitle;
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

  const productOptions = products
    .filter(p => p.current_stock > 0)
    .map(p => ({
      value: p.id,
      label: `${p.name} (In Stock: ${p.current_stock} ${p.unit})`
    }));

  const customerOptions = customers.map(c => ({ value: c.id, label: c.name }));
  const unitOptions = ["bags(50 kg)", "tonnes", "kg", "nos", "Bags", "Tonnes", "Nos"];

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
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Items</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[280px]">Product</TableHead>
                      <TableHead className="w-[120px]">Unit</TableHead>
                      <TableHead className="w-[100px]">Qty</TableHead>
                      <TableHead className="w-[120px]">Price</TableHead>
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
                      const taxable = (item?.qty || 0) * (item?.unit_price || 0);
                      const gst = taxable * ((product?.gst_rate || 0) / 100);

                      return (
                        <TableRow key={field.id}>
                          <TableCell>
                            <div onKeyDown={(e) => handleKeyDown(e, index, 'product')}>
                              <select
                                id={`item-product-${index}`}
                                className="flex h-10 w-full rounded-md border border-input bg-background px-2 py-1 text-sm shadow-sm"
                                value={watch(`items.${index}.product_id`)}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val === 'CREATE_NEW') {
                                    const name = prompt("Enter new product name:");
                                    if (name && name.trim()) {
                                      handleCreateProduct(name.trim(), index);
                                    }
                                  } else {
                                    setValue(`items.${index}.product_id`, val);
                                    const selectedProduct = products.find(p => p.id === val);
                                    if (selectedProduct && selectedProduct.unit) {
                                      setValue(`items.${index}.unit`, selectedProduct.unit);
                                    }
                                    setTimeout(() => document.getElementById(`item-unit-${index}`)?.focus(), 0);
                                  }
                                }}
                              >
                                <option value="" disabled>Select Product...</option>
                                {productOptions.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                                <option value="CREATE_NEW" className="font-bold text-primary">+ Add New Product</option>
                              </select>
                            </div>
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
                              {unitOptions.map(u => (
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
                          </TableCell>
                          <TableCell>₹{taxable.toFixed(2)}</TableCell>
                          <TableCell>
                            <div className="text-xs">
                              <div>CGST: {(gst / 2).toFixed(2)}</div>
                              <div>SGST: {(gst / 2).toFixed(2)}</div>
                            </div>
                          </TableCell>
                          <TableCell className="font-bold">₹{(taxable + gst).toFixed(2)}</TableCell>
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
          />
        </div>
      )}
    </>
  );
}
