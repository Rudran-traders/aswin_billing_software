import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import type { SupabaseClient } from '@supabase/supabase-js';
import type { StockVariant } from './supabase';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export async function fetchStockVariants(client: SupabaseClient): Promise<StockVariant[]> {
  const { data, error } = await client
    .from('stock_ledger')
    .select('product_id, unit_price, qty, type, products(id, name, unit, hsn_code, gst_rate, dimensions)');

  if (error || !data) return [];

  // Aggregate IN and OUT per (product_id, unit_price)
  const inMap: Record<string, Record<string, number>> = {};
  const outMap: Record<string, Record<string, number>> = {};
  const productInfoMap: Record<string, { name: string; unit: string; hsnCode: string; gstRate: number; dimensions?: string }> = {};

  for (const row of data) {
    const pid = row.product_id;
    const price = String(Number(row.unit_price).toFixed(2));
    const qty = Number(row.qty);
    const p = row.products as any;
    if (p && !productInfoMap[pid]) {
      productInfoMap[pid] = {
        name: p.name,
        unit: p.unit,
        hsnCode: p.hsn_code,
        gstRate: p.gst_rate,
        dimensions: p.dimensions ?? undefined,
      };
    }
    if (row.type === 'IN') {
      if (!inMap[pid]) inMap[pid] = {};
      inMap[pid][price] = (inMap[pid][price] || 0) + qty;
    } else if (row.type === 'OUT') {
      if (!outMap[pid]) outMap[pid] = {};
      outMap[pid][price] = (outMap[pid][price] || 0) + qty;
    }
  }

  const variants: StockVariant[] = [];
  for (const pid of Object.keys(inMap)) {
    for (const priceStr of Object.keys(inMap[pid])) {
      const inQty = inMap[pid][priceStr] || 0;
      const outQty = (outMap[pid]?.[priceStr]) || 0;
      const available = inQty - outQty;
      if (available > 0) {
        const info = productInfoMap[pid];
        if (info) {
          variants.push({
            productId: pid,
            productName: info.name,
            unitPrice: parseFloat(priceStr),
            availableQty: available,
            unit: info.unit,
            hsnCode: info.hsnCode,
            gstRate: info.gstRate,
            dimensions: info.dimensions,
          });
        }
      }
    }
  }

  // Sort by product name then price
  return variants.sort((a, b) =>
    a.productName.localeCompare(b.productName) || a.unitPrice - b.unitPrice
  );
}

export const UNIT_OPTIONS = ["bags(50 kg)", "tonnes", "kg", "nos", "Bags", "Tonnes", "Nos", "pcs", "meters", "feet"];

const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitWords(n: number): string {
  if (n < 20) return ones[n];
  return tens[Math.floor(n / 10)] + (n % 10 ? ' ' + ones[n % 10] : '');
}

export function numberToWords(num: number): string {
  if (num === 0) return 'Rupees Zero Only';
  const n = Math.round(Math.abs(num));

  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const hundred = Math.floor((n % 1000) / 100);
  const rem = n % 100;

  let words = '';
  if (crore) words += twoDigitWords(crore) + ' Crore ';
  if (lakh) words += twoDigitWords(lakh) + ' Lakh ';
  if (thousand) words += twoDigitWords(thousand) + ' Thousand ';
  if (hundred) words += ones[hundred] + ' Hundred ';
  if (rem) {
    if (words) words += 'and ';
    words += twoDigitWords(rem);
  }

  return 'Rupees ' + words.trim() + ' Only';
}


export function invoiceNumberToWords(num: number): string {
  return numberToWords(num).replace(/^Rupees /, 'INR ');
}
