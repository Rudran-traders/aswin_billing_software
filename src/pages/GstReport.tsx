import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, Download, Printer } from 'lucide-react';
import { format } from 'date-fns';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

type ReportRow = {
  invoiceNo: number;
  date: string;
  customerName: string;
  customerGstin: string;
  itemName: string;
  hsnCode: string;
  qty: number;
  unit: string;
  basePrice: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalGst: number;
  total: number;
  taxType: 'CGST_SGST' | 'IGST';
};

export default function GstReport() {
  const currentDate = new Date();
  const [month, setMonth] = useState(currentDate.getMonth() + 1); // 1-based
  const [year, setYear] = useState(currentDate.getFullYear());
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [generated, setGenerated] = useState(false);

  const years = Array.from({ length: 8 }, (_, i) => 2023 + i);

  const fetchReport = async () => {
    setLoading(true);
    setGenerated(false);

    const startStr = `${year}-${String(month).padStart(2, '0')}-01`;
    // Compute next month start
    const nextMonth = month === 12 ? 1 : month + 1;
    const nextYear = month === 12 ? year + 1 : year;
    const endStr = `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`;

    const { data, error } = await supabase
      .from('gst_invoices')
      .select('gst_invoice_no, created_at, customer_name, customer_gstin, tax_type, item_snapshot_json, tax_summary')
      .gte('created_at', startStr)
      .lt('created_at', endStr)
      .order('gst_invoice_no', { ascending: true });

    if (error || !data) {
      alert('Error fetching GST invoices: ' + (error?.message || 'Unknown error'));
      setLoading(false);
      return;
    }

    const reportRows: ReportRow[] = [];

    for (const inv of data) {
      const taxType: 'CGST_SGST' | 'IGST' = inv.tax_type === 'IGST' ? 'IGST' : 'CGST_SGST';
      const items: any[] = Array.isArray(inv.item_snapshot_json) ? inv.item_snapshot_json : [];

      for (const item of items) {
        const qty = Number(item.qty) || 0;
        const unitPrice = Number(item.unit_price) || 0;
        const taxable = Number(item.total_taxable) || qty * unitPrice;
        const totalGst = Number(item.total_gst) || 0;

        const cgst = taxType === 'CGST_SGST' ? totalGst / 2 : 0;
        const sgst = taxType === 'CGST_SGST' ? totalGst / 2 : 0;
        const igst = taxType === 'IGST' ? totalGst : 0;

        reportRows.push({
          invoiceNo: inv.gst_invoice_no,
          date: format(new Date(inv.created_at), 'dd/MM/yyyy'),
          customerName: inv.customer_name || '',
          customerGstin: inv.customer_gstin || '',
          itemName: item.products?.name || item.product_name || '',
          hsnCode: item.products?.hsn_code || item.hsn_code || '',
          qty,
          unit: item.products?.unit || item.unit || '',
          basePrice: unitPrice,
          taxable,
          cgst,
          sgst,
          igst,
          totalGst,
          total: taxable + totalGst,
          taxType,
        });
      }
    }

    setRows(reportRows);
    setGenerated(true);
    setLoading(false);
  };

  const totals = rows.reduce(
    (acc, r) => ({
      taxable: acc.taxable + r.taxable,
      cgst: acc.cgst + r.cgst,
      sgst: acc.sgst + r.sgst,
      igst: acc.igst + r.igst,
      totalGst: acc.totalGst + r.totalGst,
      total: acc.total + r.total,
    }),
    { taxable: 0, cgst: 0, sgst: 0, igst: 0, totalGst: 0, total: 0 }
  );

  const exportCSV = () => {
    const headers = ['Invoice No', 'Date', 'Customer', 'GSTIN', 'Item', 'HSN', 'Qty', 'Unit', 'Sale Price', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total GST', 'Total'];
    const csvRows = [
      headers,
      ...rows.map(r => [
        `GST-${r.invoiceNo}`,
        r.date,
        r.customerName.replace(/,/g, ' '),
        r.customerGstin,
        r.itemName.replace(/,/g, ' '),
        r.hsnCode,
        r.qty,
        r.unit,
        r.basePrice.toFixed(2),
        r.taxable.toFixed(2),
        r.cgst.toFixed(2),
        r.sgst.toFixed(2),
        r.igst.toFixed(2),
        r.totalGst.toFixed(2),
        r.total.toFixed(2),
      ]),
      ['', '', '', '', '', '', '', '', 'TOTAL', totals.taxable.toFixed(2), totals.cgst.toFixed(2), totals.sgst.toFixed(2), totals.igst.toFixed(2), totals.totalGst.toFixed(2), totals.total.toFixed(2)],
    ];
    const csv = csvRows.map(r => r.join(',')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `GST_Report_${MONTHS[month - 1]}_${year}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    const originalTitle = document.title;
    document.title = `GST_Report_${MONTHS[month - 1]}_${year}`;
    window.print();
    document.title = originalTitle;
  };

  return (
    <>
      {/* Screen view */}
      <div className="space-y-6 print:hidden">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Monthly GST Report</h1>
          <p className="text-muted-foreground mt-1">Per-line-item breakdown of all GST invoices for a selected month.</p>
        </div>

        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-wrap items-end gap-4">
              <div className="space-y-2">
                <Label>Month</Label>
                <select
                  value={month}
                  onChange={e => setMonth(Number(e.target.value))}
                  className="flex h-10 w-40 rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  {MONTHS.map((m, i) => (
                    <option key={i + 1} value={i + 1}>{m}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label>Year</Label>
                <select
                  value={year}
                  onChange={e => setYear(Number(e.target.value))}
                  className="flex h-10 w-32 rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  {years.map(y => <option key={y} value={y}>{y}</option>)}
                </select>
              </div>
              <Button onClick={fetchReport} disabled={loading} className="h-10">
                {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Generate Report
              </Button>
              {generated && rows.length > 0 && (
                <>
                  <Button variant="outline" onClick={exportCSV} className="h-10">
                    <Download className="mr-2 h-4 w-4" /> Export CSV
                  </Button>
                  <Button variant="outline" onClick={handlePrint} className="h-10">
                    <Printer className="mr-2 h-4 w-4" /> Print
                  </Button>
                </>
              )}
            </div>
          </CardContent>
        </Card>

        {generated && (
          <Card>
            <CardHeader>
              <CardTitle>
                GST Report — {MONTHS[month - 1]} {year}
                <span className="ml-3 text-sm font-normal text-muted-foreground">
                  {rows.length} line item{rows.length !== 1 ? 's' : ''}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {rows.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground">
                  No GST invoices found for {MONTHS[month - 1]} {year}.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Invoice No</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Customer</TableHead>
                        <TableHead>GSTIN</TableHead>
                        <TableHead>Item</TableHead>
                        <TableHead>HSN</TableHead>
                        <TableHead className="text-right">Qty</TableHead>
                        <TableHead className="text-right">Price</TableHead>
                        <TableHead className="text-right">Taxable</TableHead>
                        <TableHead className="text-right">CGST</TableHead>
                        <TableHead className="text-right">SGST</TableHead>
                        <TableHead className="text-right">IGST</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((r, i) => (
                        <TableRow key={i}>
                          <TableCell className="font-semibold text-primary">GST-{r.invoiceNo}</TableCell>
                          <TableCell className="whitespace-nowrap text-xs">{r.date}</TableCell>
                          <TableCell className="max-w-[120px] truncate text-sm">{r.customerName}</TableCell>
                          <TableCell className="text-xs font-mono">{r.customerGstin || '—'}</TableCell>
                          <TableCell className="max-w-[160px] text-sm">{r.itemName}</TableCell>
                          <TableCell className="text-xs font-mono">{r.hsnCode}</TableCell>
                          <TableCell className="text-right text-xs">{r.qty} {r.unit}</TableCell>
                          <TableCell className="text-right text-xs">₹{r.basePrice.toFixed(2)}</TableCell>
                          <TableCell className="text-right">₹{r.taxable.toFixed(2)}</TableCell>
                          <TableCell className="text-right text-xs">{r.cgst > 0 ? `₹${r.cgst.toFixed(2)}` : '—'}</TableCell>
                          <TableCell className="text-right text-xs">{r.sgst > 0 ? `₹${r.sgst.toFixed(2)}` : '—'}</TableCell>
                          <TableCell className="text-right text-xs">{r.igst > 0 ? `₹${r.igst.toFixed(2)}` : '—'}</TableCell>
                          <TableCell className="text-right font-bold">₹{r.total.toFixed(2)}</TableCell>
                        </TableRow>
                      ))}
                      {/* Summary Footer */}
                      <TableRow className="bg-slate-50 font-bold border-t-2 border-slate-300">
                        <TableCell colSpan={8} className="text-right pr-4 text-sm">TOTALS</TableCell>
                        <TableCell className="text-right">₹{totals.taxable.toFixed(2)}</TableCell>
                        <TableCell className="text-right text-xs">{totals.cgst > 0 ? `₹${totals.cgst.toFixed(2)}` : '—'}</TableCell>
                        <TableCell className="text-right text-xs">{totals.sgst > 0 ? `₹${totals.sgst.toFixed(2)}` : '—'}</TableCell>
                        <TableCell className="text-right text-xs">{totals.igst > 0 ? `₹${totals.igst.toFixed(2)}` : '—'}</TableCell>
                        <TableCell className="text-right">₹{totals.total.toFixed(2)}</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Print view */}
      {generated && rows.length > 0 && (
        <div className="hidden print:block p-6 font-sans text-black text-[11px]">
          {/* Header */}
          <div className="text-center mb-4">
            <h1 className="text-xl font-extrabold uppercase tracking-wide">RUDRAN TRADERS</h1>
            <p className="text-[10px]">No : 337,377/A Nellikuppam Main Road Karamanikuppam, Cuddalore 607 105</p>
            <p className="text-[10px]">Phone: 7395818283 | Email: rudrantraders46@gmail.com | GST: 33MDCPS8294P1ZD</p>
            <div className="border-t-2 border-black mt-2 mb-1"></div>
            <h2 className="text-base font-bold">Monthly GST Report — {MONTHS[month - 1]} {year}</h2>
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10px' }}>
            <thead>
              <tr style={{ background: '#f1f5f9' }}>
                {['Inv No', 'Date', 'Customer', 'GSTIN', 'Item', 'HSN', 'Qty', 'Price', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total'].map(h => (
                  <th key={h} style={{ border: '1px solid #334155', padding: '4px 5px', textAlign: h === 'Qty' || h === 'Price' || h === 'Taxable' || h === 'CGST' || h === 'SGST' || h === 'IGST' || h === 'Total' ? 'right' : 'left' }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} style={{ background: i % 2 === 1 ? '#f8fafc' : 'white' }}>
                  <td style={{ border: '1px solid #cbd5e1', padding: '3px 5px', fontWeight: 600 }}>GST-{r.invoiceNo}</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '3px 5px', whiteSpace: 'nowrap' }}>{r.date}</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '3px 5px' }}>{r.customerName}</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '3px 5px', fontFamily: 'monospace' }}>{r.customerGstin || '—'}</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '3px 5px' }}>{r.itemName}</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '3px 5px', fontFamily: 'monospace' }}>{r.hsnCode}</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '3px 5px', textAlign: 'right' }}>{r.qty} {r.unit}</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '3px 5px', textAlign: 'right' }}>₹{r.basePrice.toFixed(2)}</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '3px 5px', textAlign: 'right' }}>₹{r.taxable.toFixed(2)}</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '3px 5px', textAlign: 'right' }}>{r.cgst > 0 ? `₹${r.cgst.toFixed(2)}` : '—'}</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '3px 5px', textAlign: 'right' }}>{r.sgst > 0 ? `₹${r.sgst.toFixed(2)}` : '—'}</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '3px 5px', textAlign: 'right' }}>{r.igst > 0 ? `₹${r.igst.toFixed(2)}` : '—'}</td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '3px 5px', textAlign: 'right', fontWeight: 700 }}>₹{r.total.toFixed(2)}</td>
                </tr>
              ))}
              {/* Totals row */}
              <tr style={{ background: '#f1f5f9', fontWeight: 700, borderTop: '2px solid #334155' }}>
                <td colSpan={8} style={{ border: '1px solid #334155', padding: '4px 5px', textAlign: 'right' }}>TOTALS</td>
                <td style={{ border: '1px solid #334155', padding: '4px 5px', textAlign: 'right' }}>₹{totals.taxable.toFixed(2)}</td>
                <td style={{ border: '1px solid #334155', padding: '4px 5px', textAlign: 'right' }}>{totals.cgst > 0 ? `₹${totals.cgst.toFixed(2)}` : '—'}</td>
                <td style={{ border: '1px solid #334155', padding: '4px 5px', textAlign: 'right' }}>{totals.sgst > 0 ? `₹${totals.sgst.toFixed(2)}` : '—'}</td>
                <td style={{ border: '1px solid #334155', padding: '4px 5px', textAlign: 'right' }}>{totals.igst > 0 ? `₹${totals.igst.toFixed(2)}` : '—'}</td>
                <td style={{ border: '1px solid #334155', padding: '4px 5px', textAlign: 'right' }}>₹{totals.total.toFixed(2)}</td>
              </tr>
            </tbody>
          </table>

          <p style={{ marginTop: '16px', fontSize: '10px', color: '#64748b', textAlign: 'right' }}>
            Generated on {format(new Date(), 'dd MMM yyyy, hh:mm a')} — Rudran Traders GST Management System
          </p>
        </div>
      )}
    </>
  );
}
