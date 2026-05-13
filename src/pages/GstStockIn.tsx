import React, { useState, useEffect } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { supabase } from '@/lib/supabase';
import { UNIT_OPTIONS } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, Package, Plus, Trash2 } from 'lucide-react';

const productRowSchema = z.object({
  product_name: z.string().min(1, "Product name required"),
  hsn_code: z.string().min(1, "HSN code required"),
  gst_rate: z.coerce.number().min(0, "GST rate required"),
  unit: z.string().min(1, "Unit required"),
  qty: z.coerce.number().min(0.01, "Quantity required"),
  unit_price: z.coerce.number().min(0.01, "Price required"),
});

const gstStockSchema = z.object({
  supplier_name: z.string().min(1, "Supplier name required"),
  supplier_gstin: z.string().min(1, "GSTIN required"),
  supplier_phone: z.string().min(1, "Phone required"),
  eway_bill_no: z.string().min(1, "E-way Bill No. is required"),
  delivery_address: z.string().optional(),
  vehicle_no: z.string().optional(),
  bill_date: z.string().min(1, "Bill date required"),
  items: z.array(productRowSchema).min(1, "At least one product required"),
});

type GstStockForm = z.infer<typeof gstStockSchema>;

export type GstStockEntry = {
  id: string;
  user_id: string;
  bill_group_id?: string;
  supplier_name: string;
  supplier_gstin: string;
  supplier_phone: string;
  eway_bill_no?: string;
  delivery_address?: string;
  vehicle_no?: string;
  bill_date: string;
  product_name: string;
  hsn_code: string;
  gst_rate: number;
  unit: string;
  qty: number;
  unit_price: number;
  remaining_qty: number;
  created_at: string;
};

const defaultItem = {
  product_name: '',
  hsn_code: '',
  gst_rate: 18,
  unit: 'nos',
  qty: 0,
  unit_price: 0,
};

function getDefaultValues(): GstStockForm {
  return {
    supplier_name: '',
    supplier_gstin: '',
    supplier_phone: '',
    eway_bill_no: '',
    delivery_address: '',
    vehicle_no: '',
    bill_date: new Date().toISOString().slice(0, 10),
    items: [{ ...defaultItem }],
  };
}

export default function GstStockIn() {
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [ewayError, setEwayError] = useState('');
  const [stockEntries, setStockEntries] = useState<GstStockEntry[]>([]);
  const [loadingList, setLoadingList] = useState(true);

  const { register, handleSubmit, control, reset, formState: { errors } } = useForm<GstStockForm>({
    resolver: zodResolver(gstStockSchema) as any,
    defaultValues: getDefaultValues(),
  });

  const { fields, append, remove } = useFieldArray({ control, name: 'items' });

  useEffect(() => {
    fetchStockEntries();
  }, []);

  async function fetchStockEntries() {
    setLoadingList(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setLoadingList(false);
        return;
      }
      const { data, error } = await supabase
        .from('gst_stock')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && data) setStockEntries(data);
    } finally {
      setLoadingList(false);
    }
  }

  const onSubmit = async (data: GstStockForm) => {
    setLoading(true);
    setSuccessMsg('');
    setEwayError('');

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not logged in");

      // Pre-check eway_bill_no uniqueness for this user
      const { data: existingRows } = await supabase
        .from('gst_stock')
        .select('id')
        .eq('eway_bill_no', data.eway_bill_no)
        .limit(1);

      if (existingRows && existingRows.length > 0) {
        setEwayError(`E-way Bill No. "${data.eway_bill_no}" already exists. Each bill must have a unique eway number.`);
        setLoading(false);
        return;
      }

      const bill_group_id = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
            const r = Math.random() * 16 | 0;
            return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
          });

      const rows = data.items.map(item => ({
        user_id: user.id,
        bill_group_id,
        supplier_name: data.supplier_name,
        supplier_gstin: data.supplier_gstin,
        supplier_phone: data.supplier_phone,
        eway_bill_no: data.eway_bill_no,
        delivery_address: data.delivery_address || null,
        vehicle_no: data.vehicle_no || null,
        bill_date: data.bill_date,
        product_name: item.product_name,
        hsn_code: item.hsn_code,
        gst_rate: item.gst_rate,
        unit: item.unit,
        qty: item.qty,
        unit_price: item.unit_price,
        remaining_qty: item.qty,
      }));

      const { error } = await supabase.from('gst_stock').insert(rows);
      if (error) {
        if (error.message?.includes('idx_gst_stock_eway_unique') || error.code === '23505') {
          setEwayError(`E-way Bill No. "${data.eway_bill_no}" already exists. Each bill must have a unique eway number.`);
          setLoading(false);
          return;
        }
        throw new Error(error.message || error.details || JSON.stringify(error));
      }

      setSuccessMsg(`GST Stock bill added — ${rows.length} product${rows.length > 1 ? 's' : ''} recorded.`);
      reset(getDefaultValues());
      fetchStockEntries().catch(console.error);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : JSON.stringify(err);
      alert('Error adding GST stock: ' + msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">GST Stock In</h1>
        <p className="text-muted-foreground mt-2">Record incoming stock for GST billing. One E-way bill = one supplier bill with multiple products.</p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {/* Supplier Details */}
        <Card>
          <CardHeader>
            <CardTitle>Supplier Details</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="grid gap-6 md:grid-cols-3">
              <div className="space-y-2">
                <Label>Supplier / Dealer Name *</Label>
                <Input {...register('supplier_name')} placeholder="Enter supplier name" />
                {errors.supplier_name && <p className="text-sm text-red-500">{errors.supplier_name.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>GSTIN *</Label>
                <Input {...register('supplier_gstin')} placeholder="Enter GSTIN" />
                {errors.supplier_gstin && <p className="text-sm text-red-500">{errors.supplier_gstin.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>Phone *</Label>
                <Input {...register('supplier_phone')} placeholder="Enter phone number" />
                {errors.supplier_phone && <p className="text-sm text-red-500">{errors.supplier_phone.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>Bill Date *</Label>
                <Input type="date" {...register('bill_date')} />
                {errors.bill_date && <p className="text-sm text-red-500">{errors.bill_date.message}</p>}
              </div>
              <div className="space-y-2">
                <Label>E-way Bill No. *</Label>
                <Input {...register('eway_bill_no')} placeholder="Enter E-way Bill No." />
                {errors.eway_bill_no && <p className="text-sm text-red-500">{errors.eway_bill_no.message}</p>}
                {ewayError && <p className="text-sm text-red-500">{ewayError}</p>}
              </div>
              <div className="space-y-2">
                <Label>Delivery Address</Label>
                <Input {...register('delivery_address')} placeholder="Enter delivery address" />
              </div>
              <div className="space-y-2">
                <Label>Vehicle No.</Label>
                <Input {...register('vehicle_no')} placeholder="e.g. TN32 AB 1234" />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Products */}
        <Card>
          <CardHeader>
            <CardTitle>Products</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product Name *</TableHead>
                    <TableHead>HSN Code *</TableHead>
                    <TableHead>GST %</TableHead>
                    <TableHead>Unit</TableHead>
                    <TableHead>Qty *</TableHead>
                    <TableHead>Unit Price *</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {fields.map((field, index) => (
                    <TableRow key={field.id}>
                      <TableCell>
                        <Input {...register(`items.${index}.product_name`)} placeholder="Product name" />
                        {errors.items?.[index]?.product_name && (
                          <p className="text-xs text-red-500 mt-1">{errors.items[index]?.product_name?.message}</p>
                        )}
                      </TableCell>
                      <TableCell>
                        <Input {...register(`items.${index}.hsn_code`)} placeholder="e.g. 25232930" className="min-w-[90px]" />
                        {errors.items?.[index]?.hsn_code && (
                          <p className="text-xs text-red-500 mt-1">{errors.items[index]?.hsn_code?.message}</p>
                        )}
                      </TableCell>
                      <TableCell>
                        <Input type="number" step="0.01" {...register(`items.${index}.gst_rate`)} className="min-w-[70px]" />
                      </TableCell>
                      <TableCell>
                        <select
                          {...register(`items.${index}.unit`)}
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm"
                        >
                          {UNIT_OPTIONS.map(u => <option key={u} value={u}>{u}</option>)}
                        </select>
                      </TableCell>
                      <TableCell>
                        <Input type="number" step="0.01" {...register(`items.${index}.qty`)} placeholder="0.00" className="min-w-[80px]" />
                        {errors.items?.[index]?.qty && (
                          <p className="text-xs text-red-500 mt-1">{errors.items[index]?.qty?.message}</p>
                        )}
                      </TableCell>
                      <TableCell>
                        <Input type="number" step="0.01" {...register(`items.${index}.unit_price`)} placeholder="0.00" className="min-w-[90px]" />
                        {errors.items?.[index]?.unit_price && (
                          <p className="text-xs text-red-500 mt-1">{errors.items[index]?.unit_price?.message}</p>
                        )}
                      </TableCell>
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
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="mt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => append({ ...defaultItem })}
              >
                <Plus className="mr-2 h-4 w-4" /> Add Product Row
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
          <Button size="lg" type="submit" disabled={loading}>
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Package className="mr-2 h-5 w-5" />}
            Save GST Stock Bill
          </Button>
        </div>
      </form>

      {/* Stock Inventory Table */}
      <Card>
        <CardHeader>
          <CardTitle>GST Stock Inventory</CardTitle>
          <CardDescription>All GST stock entries — each row is an independent product</CardDescription>
        </CardHeader>
        <CardContent>
          {loadingList ? (
            <div className="text-center py-4">Loading...</div>
          ) : stockEntries.length === 0 ? (
            <div className="text-center py-8 text-slate-500">No GST stock entries yet. Add your first stock above.</div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Supplier</TableHead>
                    <TableHead>E-way No.</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead>HSN</TableHead>
                    <TableHead>GST%</TableHead>
                    <TableHead>Unit</TableHead>
                    <TableHead className="text-right">Price</TableHead>
                    <TableHead className="text-right">Total Qty</TableHead>
                    <TableHead className="text-right">Remaining</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stockEntries.map((entry) => (
                    <TableRow key={entry.id} className={entry.remaining_qty <= 0 ? 'opacity-40' : ''}>
                      <TableCell className="text-sm">{entry.bill_date || entry.created_at?.slice(0, 10)}</TableCell>
                      <TableCell>
                        <div className="font-semibold">{entry.supplier_name}</div>
                        {entry.supplier_gstin && <div className="text-xs text-slate-500">GSTIN: {entry.supplier_gstin}</div>}
                      </TableCell>
                      <TableCell className="text-xs font-mono">{entry.eway_bill_no || '—'}</TableCell>
                      <TableCell className="font-semibold">{entry.product_name}</TableCell>
                      <TableCell className="text-xs font-mono">{entry.hsn_code}</TableCell>
                      <TableCell>{entry.gst_rate}%</TableCell>
                      <TableCell>{entry.unit}</TableCell>
                      <TableCell className="text-right">₹{Number(entry.unit_price).toFixed(2)}</TableCell>
                      <TableCell className="text-right">{Number(entry.qty).toFixed(2)}</TableCell>
                      <TableCell className="text-right">
                        <span className={`font-bold ${entry.remaining_qty > 0 ? 'text-green-600' : 'text-red-500'}`}>
                          {Number(entry.remaining_qty).toFixed(2)}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
