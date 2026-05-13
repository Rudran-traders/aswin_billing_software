import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { supabase, type Product, type StockVariant } from '@/lib/supabase';
import { UNIT_OPTIONS, fetchStockVariants } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, X, Pencil } from 'lucide-react';

const schema = z.object({
  product_id: z.string().min(1, "Product is required"),
  unit: z.string().min(1, "Unit is required"),
  qty: z.coerce.number().min(0.01, "Quantity must be greater than 0"),
  unit_price: z.coerce.number().min(0, "Unit price must be positive"),
});

type FormData = z.infer<typeof schema>;

type NewProductForm = {
  name: string;
  hsn_code: string;
  gst_rate: string;
  unit: string;
  dimensions: string;
};

const emptyNewProduct: NewProductForm = { name: '', hsn_code: '', gst_rate: '18', unit: 'nos', dimensions: '' };

type EditProductForm = {
  id: string;
  name: string;
  hsn_code: string;
  gst_rate: string;
  unit: string;
  dimensions: string;
};

const emptyEditProduct: EditProductForm = { id: '', name: '', hsn_code: '', gst_rate: '18', unit: 'nos', dimensions: '' };

export default function Dashboard() {
  const [products, setProducts] = useState<Product[]>([]);
  const [variants, setVariants] = useState<StockVariant[]>([]);
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [showProductDialog, setShowProductDialog] = useState(false);
  const [newProduct, setNewProduct] = useState<NewProductForm>(emptyNewProduct);
  const [creatingProduct, setCreatingProduct] = useState(false);
  const [inclusivePurchaseGst, setInclusivePurchaseGst] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [editProduct, setEditProduct] = useState<EditProductForm>(emptyEditProduct);
  const [savingEdit, setSavingEdit] = useState(false);

  const { register, handleSubmit, setValue, watch, reset, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema) as any,
    defaultValues: { product_id: '', unit: 'nos' }
  });

  const selectedProductId = watch('product_id');
  const watchedUnitPrice = watch('unit_price');

  const selectedProduct = products.find(p => p.id === selectedProductId);
  const gstRate = selectedProduct?.gst_rate ?? 0;
  const enteredPrice = Number(watchedUnitPrice) || 0;
  const basePurchasePrice = (inclusivePurchaseGst && gstRate > 0)
    ? enteredPrice / (1 + gstRate / 100)
    : enteredPrice;
  const gstOnPurchase = basePurchasePrice * (gstRate / 100);

  useEffect(() => {
    fetchProducts();
    refreshVariants();
  }, []);

  useEffect(() => {
    if (selectedProductId) {
      const product = products.find(p => p.id === selectedProductId);
      if (product && product.unit) {
        setValue('unit', product.unit);
      }
    }
  }, [selectedProductId, products, setValue]);

  async function fetchProducts() {
    try {
      const { data, error } = await supabase.from('products').select('*').order('name', { ascending: true });
      if (!error && data) setProducts(data);
    } catch (err) {
      console.error('Unexpected error fetching products:', err);
    }
  }

  async function refreshVariants() {
    const v = await fetchStockVariants(supabase);
    setVariants(v);
  }

  const handleCreateProduct = async () => {
    if (!newProduct.name.trim()) return;
    setCreatingProduct(true);
    const { data: { user } } = await supabase.auth.getUser();

    const { data, error } = await supabase.from('products').insert({
      user_id: user?.id,
      name: newProduct.name.trim(),
      hsn_code: newProduct.hsn_code.trim() || '0000',
      gst_rate: parseFloat(newProduct.gst_rate) || 18,
      unit: newProduct.unit || 'nos',
      dimensions: newProduct.dimensions.trim() || null,
      current_stock: 0
    }).select().single();

    if (error) {
      alert('Error creating product: ' + error.message);
    } else if (data) {
      await fetchProducts();
      setValue('product_id', data.id);
      setValue('unit', data.unit);
      setShowProductDialog(false);
      setNewProduct(emptyNewProduct);
    }
    setCreatingProduct(false);
  };

  const openEditDialog = (p: Product) => {
    setEditProduct({
      id: p.id,
      name: p.name,
      hsn_code: p.hsn_code ?? '',
      gst_rate: String(p.gst_rate ?? 18),
      unit: p.unit ?? 'nos',
      dimensions: p.dimensions ?? '',
    });
    setShowEditDialog(true);
  };

  const handleUpdateProduct = async () => {
    if (!editProduct.name.trim()) return;
    setSavingEdit(true);
    const { error } = await supabase
      .from('products')
      .update({
        name: editProduct.name.trim(),
        hsn_code: editProduct.hsn_code.trim() || '0000',
        gst_rate: parseFloat(editProduct.gst_rate) || 18,
        unit: editProduct.unit || 'nos',
        dimensions: editProduct.dimensions.trim() || null,
      })
      .eq('id', editProduct.id);

    if (error) {
      alert('Error updating product: ' + error.message);
    } else {
      await fetchProducts();
      await refreshVariants();
      setShowEditDialog(false);
      setEditProduct(emptyEditProduct);
    }
    setSavingEdit(false);
  };

  const onSubmit = async (data: FormData) => {
    setLoading(true);
    setSuccessMsg('');

    const product = products.find(p => p.id === data.product_id);
    if (!product) return;

    const basePrice = (inclusivePurchaseGst && product.gst_rate > 0)
      ? data.unit_price / (1 + product.gst_rate / 100)
      : data.unit_price;

    const taxable = data.qty * basePrice;
    const gstAmount = taxable * (product.gst_rate / 100);

    const { error } = await supabase.from('stock_ledger').insert({
      product_id: data.product_id,
      qty: data.qty,
      type: 'IN',
      vehicle_no: "",
      unit_price: basePrice,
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
      refreshVariants();
    }
  };

  const productOptions = products.map(p => ({
    value: p.id,
    label: p.name
  }));

  return (
    <div className="flex flex-col space-y-6 pb-6">
      <h1 className="text-3xl font-bold tracking-tight shrink-0">Dashboard (Stock IN)</h1>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Stock Intake Form */}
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
                        setShowProductDialog(true);
                      } else {
                        setValue('product_id', val);
                      }
                    }}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background"
                  >
                    <option value="" disabled>Select or Create Product...</option>
                    {products.map(p => <option key={p.id} value={p.id}>{p.name}{p.dimensions ? ` (${p.dimensions})` : ''}</option>)}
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
                      {UNIT_OPTIONS.map(u => (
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
                    <Label className="text-base">
                      Unit Price {inclusivePurchaseGst ? '(incl. GST)' : '(excl. GST)'}
                    </Label>
                    <Input type="number" step="0.01" {...register('unit_price')} placeholder="0.00" />
                    {errors.unit_price && <p className="text-sm text-red-500">{errors.unit_price.message}</p>}
                  </div>
                </div>
              </div>

              <div className="mt-4 space-y-2">
                <label className="flex items-center gap-2 cursor-pointer text-sm select-none">
                  <input
                    type="checkbox"
                    checked={inclusivePurchaseGst}
                    onChange={e => setInclusivePurchaseGst(e.target.checked)}
                    className="rounded border-gray-300"
                  />
                  <span className="font-medium">Price includes GST</span>
                </label>
                {inclusivePurchaseGst && enteredPrice > 0 && gstRate > 0 && (
                  <div className="p-2 bg-blue-50 border border-blue-100 rounded text-xs text-blue-700 space-y-0.5">
                    <div>Base (excl. GST): ₹{basePurchasePrice.toFixed(2)}</div>
                    <div>GST ({gstRate}%): ₹{gstOnPurchase.toFixed(2)}</div>
                    <div className="font-semibold">Total paid: ₹{enteredPrice.toFixed(2)}</div>
                  </div>
                )}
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

        {/* Inventory — variant rows (one row per product+price combination) */}
        <Card className="flex flex-col shadow-sm min-h-0">
          <CardHeader className="shrink-0 bg-slate-50/50 border-b border-border/50">
            <CardTitle>Inventory ({variants.length} variant{variants.length !== 1 ? 's' : ''} across {products.length} product{products.length !== 1 ? 's' : ''})</CardTitle>
          </CardHeader>
          <CardContent className="flex-1 overflow-y-auto p-0">
            {variants.length === 0 && products.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground flex flex-col items-center">
                <p className="text-lg font-medium">No products yet.</p>
                <p className="text-sm mt-1">Create a product and add stock to see inventory here.</p>
              </div>
            ) : variants.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground flex flex-col items-center">
                <p className="text-lg font-medium">No stock in inventory.</p>
                <p className="text-sm mt-1">Add material intake to see stock here.</p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead>HSN</TableHead>
                    <TableHead>GST%</TableHead>
                    <TableHead className="text-right">Buy Price</TableHead>
                    <TableHead className="text-right">Available</TableHead>
                    <TableHead className="w-[50px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {variants.map((v, idx) => (
                    <TableRow key={`${v.productId}-${v.unitPrice}-${idx}`}>
                      <TableCell>
                        <div className="font-semibold">{v.productName}</div>
                        {v.dimensions && <div className="text-xs text-muted-foreground">{v.dimensions}</div>}
                      </TableCell>
                      <TableCell className="text-xs font-mono">{v.hsnCode}</TableCell>
                      <TableCell>{v.gstRate}%</TableCell>
                      <TableCell className="text-right font-semibold">₹{v.unitPrice.toFixed(2)}</TableCell>
                      <TableCell className="text-right">
                        <span className="font-bold text-primary">
                          {v.availableQty.toFixed(2)} <span className="text-xs font-normal text-muted-foreground">{v.unit}</span>
                        </span>
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            const p = products.find(pr => pr.id === v.productId);
                            if (p) openEditDialog(p);
                          }}
                          title="Edit product details"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Edit Product Dialog (overlay) */}
      {showEditDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-6 relative">
            <button onClick={() => { setShowEditDialog(false); setEditProduct(emptyEditProduct); }} className="absolute top-3 right-3 text-slate-400 hover:text-slate-600">
              <X className="h-5 w-5" />
            </button>
            <h2 className="text-lg font-bold mb-4">Edit Product</h2>
            <div className="space-y-4">
              <div className="space-y-1">
                <Label>Product Name *</Label>
                <Input value={editProduct.name} onChange={e => setEditProduct(p => ({ ...p, name: e.target.value }))} placeholder="e.g. Cement, Steel TMT Bar" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <Label>HSN Code *</Label>
                  <Input value={editProduct.hsn_code} onChange={e => setEditProduct(p => ({ ...p, hsn_code: e.target.value }))} placeholder="e.g. 25232930" />
                </div>
                <div className="space-y-1">
                  <Label>GST Rate (%)</Label>
                  <Input type="number" value={editProduct.gst_rate} onChange={e => setEditProduct(p => ({ ...p, gst_rate: e.target.value }))} placeholder="18" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <Label>Unit</Label>
                  <select
                    value={editProduct.unit}
                    onChange={e => setEditProduct(p => ({ ...p, unit: e.target.value }))}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    {UNIT_OPTIONS.map(u => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Dimensions (mm)</Label>
                  <Input value={editProduct.dimensions} onChange={e => setEditProduct(p => ({ ...p, dimensions: e.target.value }))} placeholder="e.g. 8mm, 10mm x 12m" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => { setShowEditDialog(false); setEditProduct(emptyEditProduct); }}>Cancel</Button>
                <Button onClick={handleUpdateProduct} disabled={savingEdit || !editProduct.name.trim()}>
                  {savingEdit ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Save Changes
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Product Creation Dialog (overlay) */}
      {showProductDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-6 relative">
            <button onClick={() => { setShowProductDialog(false); setNewProduct(emptyNewProduct); }} className="absolute top-3 right-3 text-slate-400 hover:text-slate-600">
              <X className="h-5 w-5" />
            </button>
            <h2 className="text-lg font-bold mb-4">Add New Product</h2>
            <div className="space-y-4">
              <div className="space-y-1">
                <Label>Product Name *</Label>
                <Input value={newProduct.name} onChange={e => setNewProduct(p => ({ ...p, name: e.target.value }))} placeholder="e.g. Cement, Steel TMT Bar" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <Label>HSN Code *</Label>
                  <Input value={newProduct.hsn_code} onChange={e => setNewProduct(p => ({ ...p, hsn_code: e.target.value }))} placeholder="e.g. 25232930" />
                </div>
                <div className="space-y-1">
                  <Label>GST Rate (%)</Label>
                  <Input type="number" value={newProduct.gst_rate} onChange={e => setNewProduct(p => ({ ...p, gst_rate: e.target.value }))} placeholder="18" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <Label>Unit</Label>
                  <select
                    value={newProduct.unit}
                    onChange={e => setNewProduct(p => ({ ...p, unit: e.target.value }))}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    {UNIT_OPTIONS.map(u => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Dimensions (mm)</Label>
                  <Input value={newProduct.dimensions} onChange={e => setNewProduct(p => ({ ...p, dimensions: e.target.value }))} placeholder="e.g. 8mm, 10mm x 12m" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => { setShowProductDialog(false); setNewProduct(emptyNewProduct); }}>Cancel</Button>
                <Button onClick={handleCreateProduct} disabled={creatingProduct || !newProduct.name.trim()}>
                  {creatingProduct ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Create Product
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
