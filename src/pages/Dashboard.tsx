import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { supabase, type Product } from '@/lib/supabase';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Loader2 } from 'lucide-react';

const schema = z.object({
  product_id: z.string().min(1, "Product is required"),
  unit: z.string().min(1, "Unit is required"),
  qty: z.coerce.number().min(0.01, "Quantity must be greater than 0"),
  unit_price: z.coerce.number().min(0, "Unit price must be positive"),
});

type FormData = z.infer<typeof schema>;

export default function Dashboard() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const { register, handleSubmit, setValue, watch, reset, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema) as any,
    defaultValues: { product_id: '', unit: 'nos' }
  });

  const selectedProductId = watch('product_id');

  useEffect(() => {
    fetchProducts();
  }, []);

  useEffect(() => {
    if (selectedProductId) {
      const product = products.find(p => p.id === selectedProductId);
      if (product && product.unit) {
        // Map common DB units to the requested dropdown cases if needed, otherwise use it
        setValue('unit', product.unit);
      }
    }
  }, [selectedProductId, products, setValue]);

  async function fetchProducts() {
    try {
      // Sort alphabetically logic ensures products load in alphabetical order
      const { data, error } = await supabase.from('products').select('*').order('name', { ascending: true });
      if (!error && data) {
        setProducts(data);
      }
    } catch (err) {
      console.error('Unexpected error fetching products:', err);
    }
  }

  const handleCreateProduct = async (name: string) => {
    setLoading(true);
    const newProduct = {
      id: 'p' + Date.now(), // Generate ID for local mock scenarios primarily
      name,
      hsn_code: '0000',
      gst_rate: 18.0,
      unit: watch('unit') || 'nos',
      current_stock: 0
    };

    const { data, error } = await supabase.from('products').insert(newProduct).select().single();
    if (error) {
      console.error(error);
      alert('Error creating product: ' + error.message);
    } else if (data) {
      await fetchProducts();
      setValue('product_id', data.id);
    }
    setLoading(false);
  };

  const onSubmit = async (data: FormData) => {
    setLoading(true);
    setSuccessMsg('');

    const product = products.find(p => p.id === data.product_id);
    if (!product) return;

    const taxable = data.qty * data.unit_price;
    const gstAmount = taxable * (product.gst_rate / 100);

    const { error } = await supabase.from('stock_ledger').insert({
      product_id: data.product_id,
      qty: data.qty,
      type: 'IN',
      vehicle_no: "", // Removed from UI, sending empty string to DB
      unit_price: data.unit_price,
      total_taxable: taxable,
      total_gst: gstAmount
    });

    setLoading(false);

    if (error) {
      alert('Error adding stock: ' + error.message);
    } else {
      setSuccessMsg('Stock added successfully!');
      reset();
      fetchProducts();
    }
  };

  const productOptions = products.map(p => ({
    value: p.id,
    label: p.name
  }));

  const unitOptions = ["bags(50 kg)", "tonnes", "kg", "nos", "Bags", "Tonnes", "Nos"];

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)] space-y-6 pb-6">
      <h1 className="text-3xl font-bold tracking-tight shrink-0">Dashboard (Stock IN)</h1>

      <div className="grid gap-6 md:grid-cols-2 flex-1 min-h-0">
        <Card className="flex flex-col shadow-sm">
          <CardHeader className="shrink-0">
            <CardTitle>Record Material Intake</CardTitle>
          </CardHeader>
          <CardContent className="flex-1 flex flex-col">
            <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col flex-1">

              <div className="space-y-6">
                <div className="space-y-3">
                  <Label className="text-base">Product</Label>
                  <select
                    value={selectedProductId || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'CREATE_NEW') {
                        const name = prompt('Enter new product name:');
                        if (name && name.trim()) handleCreateProduct(name.trim());
                      } else {
                        setValue('product_id', val);
                      }
                    }}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background"
                  >
                    <option value="" disabled>Select or Create Product...</option>
                    {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    <option value="CREATE_NEW" className="font-bold text-primary">+ Add New Product</option>
                  </select>
                  <Input type="hidden" {...register('product_id')} />
                  {errors.product_id && <p className="text-sm text-red-500">{errors.product_id.message}</p>}
                </div>

                <div className="grid grid-cols-3 gap-6">
                  <div className="space-y-3">
                    <Label className="text-base">Unit</Label>
                    <select
                      {...register('unit')}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {unitOptions.map(u => (
                        <option key={u} value={u}>{u}</option>
                      ))}
                    </select>
                    {errors.unit && <p className="text-sm text-red-500">{errors.unit.message}</p>}
                  </div>
                  <div className="space-y-3">
                    <Label className="text-base">Quantity</Label>
                    <Input type="number" step="0.01" {...register('qty')} placeholder="0.00" />
                    {errors.qty && <p className="text-sm text-red-500">{errors.qty.message}</p>}
                  </div>
                  <div className="space-y-3">
                    <Label className="text-base">Unit Price</Label>
                    <Input type="number" step="0.01" {...register('unit_price')} placeholder="0.00" />
                    {errors.unit_price && <p className="text-sm text-red-500">{errors.unit_price.message}</p>}
                  </div>
                </div>
              </div>

              <div className="mt-auto pt-8 space-y-4">
                <Button type="submit" size="lg" className="w-full h-14 text-lg font-semibold" disabled={loading}>
                  {loading ? <Loader2 className="mr-2 h-6 w-6 animate-spin" /> : null}
                  Add Stock
                </Button>

                {successMsg && (
                  <div className="p-4 bg-green-100 text-green-800 rounded-md text-base text-center font-medium">
                    {successMsg}
                  </div>
                )}
              </div>
            </form>
          </CardContent>
        </Card>

        <Card className="flex flex-col shadow-sm min-h-0">
          <CardHeader className="shrink-0 bg-slate-50/50 border-b border-border/50">
            <CardTitle>Current Inventory</CardTitle>
          </CardHeader>
          <CardContent className="flex-1 overflow-y-auto p-0">
            <div className="divide-y divide-border/50">
              {products.filter(p => Number(p.current_stock) > 0).map(product => (
                <div key={product.id} className="flex items-center justify-between hover:bg-muted/50 transition-colors p-4">
                  <div>
                    <p className="font-semibold text-lg text-foreground">{product.name}</p>
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mt-1">HSN: {product.hsn_code}</p>
                  </div>
                  <div className="text-right px-4 py-2 bg-primary/5 rounded-lg border border-primary/20">
                    <p className="text-2xl font-bold text-primary">
                      {product.current_stock} <span className="text-sm font-semibold text-primary/80">{product.unit}</span>
                    </p>
                  </div>
                </div>
              ))}
              {products.filter(p => Number(p.current_stock) > 0).length === 0 && (
                <div className="p-8 text-center text-muted-foreground flex flex-col items-center">
                  <p className="text-lg font-medium">Inventory is empty.</p>
                  <p className="text-sm mt-1">Add material intake first to see items here.</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
