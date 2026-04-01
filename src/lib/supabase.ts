import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || import.meta.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = !!supabaseUrl && !!supabaseAnonKey;

if (!isSupabaseConfigured) {
  console.error('Missing Supabase environment variables. Please check your .env file.');
}

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder'
);

export type Product = {
  id: string;
  user_id: string;
  name: string;
  hsn_code: string;
  gst_rate: number;
  unit: string;
  dimensions?: string;
  current_stock: number;
  created_at?: string;
};

export type Partner = {
  id: string;
  user_id: string;
  name: string;
  gstin: string;
  phone: string;
  delivery_address?: string;
  type: 'Supplier' | 'Customer';
  created_at?: string;
};

export type Invoice = {
  id: string;
  user_id: string;
  customer_id: string;
  invoice_no: number;
  total_taxable: number;
  total_gst: number;
  total_amount: number;
  created_at: string;
};

export type StockVariant = {
  productId: string;
  productName: string;
  unitPrice: number;
  availableQty: number;
  unit: string;
  hsnCode: string;
  gstRate: number;
  dimensions?: string;
};

export type StockLedger = {
  id: string;
  user_id: string;
  product_id: string;
  partner_id?: string;
  invoice_id?: string;
  qty: number;
  type: 'IN' | 'OUT';
  vehicle_no: string;
  unit_price: number;
  total_taxable: number;
  total_gst: number;
  created_at: string;
};
