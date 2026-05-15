import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, Download, Printer, Pencil, X } from 'lucide-react';
import { format } from 'date-fns';
import { InvoicePrint } from '@/components/InvoicePrint';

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

type PrintFields = {
  eway_bill_no: string;
  vehicle_no: string;
  delivery_address: string;
  payment_mode: string;
  irn: string;
  ack_no: string;
  ack_date: string;
  delivery_note: string;
  reference_no: string;
  other_references: string;
  buyer_order_no: string;
  buyer_order_date: string;
  dispatch_doc_no: string;
  delivery_note_date: string;
  dispatched_through: string;
  destination: string;
  lr_rr_no: string;
  terms_of_delivery: string;
};

export default function GstReport() {
  const currentDate = new Date();
  const [month, setMonth] = useState(currentDate.getMonth() + 1);
  const [year, setYear] = useState(currentDate.getFullYear());
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [generated, setGenerated] = useState(false);

  const [gstInvoices, setGstInvoices] = useState<any[]>([]);
  const [loadingInvoices, setLoadingInvoices] = useState(true);
  const [lastInvoiceData, setLastInvoiceData] = useState<any>(null);

  // Edit popup state — only bill_date + eway_bill_no
  const [editInvoice, setEditInvoice] = useState<any | null>(null);
  const [editBillDate, setEditBillDate] = useState('');
  const [editEwayBillNo, setEditEwayBillNo] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  // Pre-print popup state — temporary values, optionally saved
  const [printDialogInv, setPrintDialogInv] = useState<any | null>(null);
  const [printFields, setPrintFields] = useState<PrintFields>({
    eway_bill_no: '',
    vehicle_no: '',
    delivery_address: '',
    payment_mode: 'Cash',
    irn: '',
    ack_no: '',
    ack_date: '',
    delivery_note: '',
    reference_no: '',
    other_references: '',
    buyer_order_no: '',
    buyer_order_date: '',
    dispatch_doc_no: '',
    delivery_note_date: '',
    dispatched_through: '',
    destination: '',
    lr_rr_no: '',
    terms_of_delivery: '',
  });
  const [printSaving, setPrintSaving] = useState(false);

  useEffect(() => {
    fetchInvoices();
  }, []);

  async function fetchInvoices() {
    setLoadingInvoices(true);
    try {
      const { data, error } = await supabase
        .from('gst_invoices')
        .select('*')
        .order('gst_invoice_no', { ascending: false });
      if (!error && data) setGstInvoices(data);
    } finally {
      setLoadingInvoices(false);
    }
  }

  // ── Edit popup (date + eway bill no only) ───────────────────────────────────

  function openEditPopup(inv: any) {
    setEditBillDate(inv.bill_date || inv.created_at?.slice(0, 10) || '');
    setEditEwayBillNo(inv.eway_bill_no || '');
    setEditInvoice(inv);
  }

  async function handleSaveEdit() {
    if (!editInvoice) return;
    setEditSaving(true);
    try {
      const { error } = await supabase
        .from('gst_invoices')
        .update({
          bill_date: editBillDate || null,
          eway_bill_no: editEwayBillNo || null,
        })
        .eq('id', editInvoice.id);

      if (error) throw error;
      setEditInvoice(null);
      fetchInvoices();
    } catch (err: any) {
      alert('Error saving: ' + err.message);
    } finally {
      setEditSaving(false);
    }
  }

  // ── Pre-print popup (temporary fields, not saved unless user chooses) ───────

  function openPrintDialog(inv: any) {
    setPrintFields({
      eway_bill_no: inv.eway_bill_no || '',
      vehicle_no: inv.vehicle_no || '',
      delivery_address: inv.delivery_address || '',
      payment_mode: inv.payment_mode || 'Cash',
      irn: '',
      ack_no: '',
      ack_date: '',
      delivery_note: '',
      reference_no: '',
      other_references: '',
      buyer_order_no: '',
      buyer_order_date: '',
      dispatch_doc_no: '',
      delivery_note_date: '',
      dispatched_through: '',
      destination: '',
      lr_rr_no: '',
      terms_of_delivery: '',
    });
    setPrintDialogInv(inv);
  }

  async function handlePrintWithFields(save: boolean) {
    if (!printDialogInv) return;
    if (save) {
      setPrintSaving(true);
      try {
        const { error } = await supabase
          .from('gst_invoices')
          .update({
            eway_bill_no: printFields.eway_bill_no || null,
            vehicle_no: printFields.vehicle_no || null,
            delivery_address: printFields.delivery_address || null,
            payment_mode: printFields.payment_mode || null,
          })
          .eq('id', printDialogInv.id);
        if (error) throw error;
        fetchInvoices();
      } catch (err: any) {
        alert('Error saving: ' + err.message);
        setPrintSaving(false);
        return;
      }
      setPrintSaving(false);
    }

    const inv = printDialogInv;
    setLastInvoiceData({
      invoice: { ...inv, invoice_no: inv.gst_invoice_no, eway_bill_no: printFields.eway_bill_no },
      customer: { name: inv.customer_name, gstin: inv.customer_gstin, phone: inv.customer_phone },
      items: inv.item_snapshot_json,
      paymentMode: printFields.payment_mode || 'Cash',
      taxType: inv.tax_type || 'CGST_SGST',
      deliveryAddress: printFields.delivery_address || '',
      vehicleNo: printFields.vehicle_no || '',
      ewayBillNo: printFields.eway_bill_no || '',
      irn: printFields.irn || '',
      ackNo: printFields.ack_no || '',
      ackDate: printFields.ack_date || '',
      deliveryNote: printFields.delivery_note || '',
      referenceNo: printFields.reference_no || '',
      otherReferences: printFields.other_references || '',
      buyerOrderNo: printFields.buyer_order_no || '',
      buyerOrderDate: printFields.buyer_order_date || '',
      dispatchDocNo: printFields.dispatch_doc_no || '',
      deliveryNoteDate: printFields.delivery_note_date || '',
      dispatchedThrough: printFields.dispatched_through || '',
      destination: printFields.destination || '',
      lrRrNo: printFields.lr_rr_no || '',
      termsOfDelivery: printFields.terms_of_delivery || '',
    });
    setPrintDialogInv(null);

    setTimeout(() => {
      const originalTitle = document.title;
      document.title = `GST_Invoice_GST-${inv.gst_invoice_no}`;
      window.print();
      document.title = originalTitle;
      setLastInvoiceData(null);
    }, 100);
  }

  // ── Monthly report ──────────────────────────────────────────────────────────

  const years = Array.from({ length: 8 }, (_, i) => 2023 + i);

  const fetchReport = async () => {
    setLoading(true);
    setGenerated(false);

    const startStr = `${year}-${String(month).padStart(2, '0')}-01`;
    const nextMonth = month === 12 ? 1 : month + 1;
    const nextYear = month === 12 ? year + 1 : year;
    const endStr = `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`;

    const { data, error } = await supabase
      .from('gst_invoices')
      .select('gst_invoice_no, created_at, bill_date, customer_name, customer_gstin, tax_type, item_snapshot_json, tax_summary')
      .gte('bill_date', startStr)
      .lt('bill_date', endStr)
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
          date: format(new Date(inv.bill_date || inv.created_at), 'dd/MM/yyyy'),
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
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `GST_Report_${MONTHS[month - 1]}_${year}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    setLastInvoiceData(null);
    const originalTitle = document.title;
    document.title = `GST_Report_${MONTHS[month - 1]}_${year}`;
    window.print();
    document.title = originalTitle;
  };

  return (
    <>
      {/* ── Screen view ──────────────────────────────────────────────────────── */}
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
                    <Printer className="mr-2 h-4 w-4" /> Print Report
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

        {/* GST Invoices Ledger */}
        <Card>
          <CardHeader>
            <CardTitle>GST Invoices Ledger</CardTitle>
          </CardHeader>
          <CardContent>
            {loadingInvoices ? (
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
                          <div className="text-xs text-slate-500 mt-0.5">{inv.bill_date || inv.created_at?.slice(0, 10)}</div>
                          {inv.eway_bill_no && (
                            <div className="text-xs text-slate-400 mt-0.5 font-mono">Eway: {inv.eway_bill_no}</div>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="font-semibold">{inv.customer_name}</div>
                          {inv.customer_gstin && <div className="text-xs text-slate-500">GSTIN: {inv.customer_gstin}</div>}
                          {inv.vehicle_no && <div className="text-xs text-slate-400">Vehicle: {inv.vehicle_no}</div>}
                        </TableCell>
                        <TableCell className="text-right">₹{Number(taxSum.total_taxable).toFixed(2)}</TableCell>
                        <TableCell className="text-right">₹{Number(taxSum.total_gst).toFixed(2)}</TableCell>
                        <TableCell className="text-right font-bold">₹{Number(inv.total_amount).toFixed(2)}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button variant="outline" size="sm" onClick={() => openEditPopup(inv)}>
                              <Pencil className="w-4 h-4 mr-1" /> Edit
                            </Button>
                            <Button variant="outline" size="sm" onClick={() => openPrintDialog(inv)}>
                              <Printer className="w-4 h-4 mr-1" /> Print
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── Print view — monthly report ──────────────────────────────────────── */}
      {generated && rows.length > 0 && (
        <div className="hidden print:block p-6 font-sans text-black text-[11px]">
          <div className="text-center mb-4">
            <h1 className="text-xl font-extrabold uppercase tracking-wide">ASWIN ASSOCIATES</h1>
            <p className="text-[10px]">19, Abdul Kalam Nagar, Karamanikuppam, Nellikuppam, Cuddalore 607109</p>
            <p className="text-[10px]">Phone: 9095229609 / +91 63825 97244 | Email: aswinassociates75@gmail.com | GST: 33CMBPC7845Q1ZO</p>
            <div className="border-t-2 border-black mt-2 mb-1"></div>
            <h2 className="text-base font-bold">Monthly GST Report — {MONTHS[month - 1]} {year}</h2>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10px' }}>
            <thead>
              <tr style={{ background: '#f1f5f9' }}>
                {['Inv No', 'Date', 'Customer', 'GSTIN', 'Item', 'HSN', 'Qty', 'Price', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total'].map(h => (
                  <th key={h} style={{ border: '1px solid #334155', padding: '4px 5px', textAlign: ['Qty', 'Price', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total'].includes(h) ? 'right' : 'left' }}>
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
            Generated on {format(new Date(), 'dd MMM yyyy, hh:mm a')} — Aswin Associates GST Management System
          </p>
        </div>
      )}

      {/* ── Print view — single invoice ──────────────────────────────────────── */}
      {lastInvoiceData && (
        <div className="hidden print:block absolute top-0 left-0 w-full min-h-full bg-white z-[9999] m-0 p-0">
          <InvoicePrint
            invoice={lastInvoiceData.invoice}
            items={lastInvoiceData.items}
            customer={lastInvoiceData.customer}
            paymentMode={lastInvoiceData.paymentMode}
            taxType={lastInvoiceData.taxType}
            deliveryAddress={lastInvoiceData.deliveryAddress}
            ewayBillNo={lastInvoiceData.ewayBillNo}
            vehicleNo={lastInvoiceData.vehicleNo}
            irn={lastInvoiceData.irn}
            ackNo={lastInvoiceData.ackNo}
            ackDate={lastInvoiceData.ackDate}
            deliveryNote={lastInvoiceData.deliveryNote}
            referenceNo={lastInvoiceData.referenceNo}
            otherReferences={lastInvoiceData.otherReferences}
            buyerOrderNo={lastInvoiceData.buyerOrderNo}
            buyerOrderDate={lastInvoiceData.buyerOrderDate}
            dispatchDocNo={lastInvoiceData.dispatchDocNo}
            deliveryNoteDate={lastInvoiceData.deliveryNoteDate}
            dispatchedThrough={lastInvoiceData.dispatchedThrough}
            destination={lastInvoiceData.destination}
            lrRrNo={lastInvoiceData.lrRrNo}
            termsOfDelivery={lastInvoiceData.termsOfDelivery}
          />
        </div>
      )}

      {/* ── Edit Popup — Bill Date & Eway Bill No only ───────────────────────── */}
      {editInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-sm mx-4 relative">
            <div className="flex items-center justify-between p-5 border-b">
              <div>
                <h2 className="text-lg font-bold">Edit Invoice Details</h2>
                <p className="text-sm text-slate-500">
                  GST-{editInvoice.gst_invoice_no} · {editInvoice.customer_name}
                </p>
              </div>
              <button onClick={() => setEditInvoice(null)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="space-y-1">
                <Label>Bill Date</Label>
                <Input
                  type="date"
                  value={editBillDate}
                  onChange={e => setEditBillDate(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>E-way Bill No.</Label>
                <Input
                  value={editEwayBillNo}
                  onChange={e => setEditEwayBillNo(e.target.value)}
                  placeholder="Enter e-way bill number"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 p-5 border-t">
              <Button variant="outline" onClick={() => setEditInvoice(null)}>Cancel</Button>
              <Button onClick={handleSaveEdit} disabled={editSaving}>
                {editSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Save
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── Pre-Print Popup — temporary fields ──────────────────────────────── */}
      {printDialogInv && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl mx-4 relative">
            <div className="flex items-center justify-between p-5 border-b">
              <div>
                <h2 className="text-lg font-bold">Print Details</h2>
                <p className="text-sm text-slate-500">
                  GST-{printDialogInv.gst_invoice_no} · {printDialogInv.customer_name}
                </p>
              </div>
              <button onClick={() => setPrintDialogInv(null)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5 space-y-5 overflow-y-auto max-h-[70vh]">

              {/* e-Invoice fields */}
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">e-Invoice</p>
                <div className="grid grid-cols-1 gap-3">
                  <div className="space-y-1">
                    <Label>IRN</Label>
                    <Input value={printFields.irn} onChange={e => setPrintFields(f => ({ ...f, irn: e.target.value }))} placeholder="IRN number" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label>Ack No.</Label>
                      <Input value={printFields.ack_no} onChange={e => setPrintFields(f => ({ ...f, ack_no: e.target.value }))} placeholder="Ack number" />
                    </div>
                    <div className="space-y-1">
                      <Label>Ack Date</Label>
                      <Input value={printFields.ack_date} onChange={e => setPrintFields(f => ({ ...f, ack_date: e.target.value }))} placeholder="dd-mm-yyyy" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Shipment fields */}
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Shipment</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>E-way Bill No.</Label>
                    <Input value={printFields.eway_bill_no} onChange={e => setPrintFields(f => ({ ...f, eway_bill_no: e.target.value }))} placeholder="Eway bill no." />
                  </div>
                  <div className="space-y-1">
                    <Label>Vehicle No.</Label>
                    <Input value={printFields.vehicle_no} onChange={e => setPrintFields(f => ({ ...f, vehicle_no: e.target.value }))} placeholder="TN32 AB 1234" />
                  </div>
                  <div className="space-y-1">
                    <Label>Bill of Lading / LR-RR No.</Label>
                    <Input value={printFields.lr_rr_no} onChange={e => setPrintFields(f => ({ ...f, lr_rr_no: e.target.value }))} placeholder="LR/RR number" />
                  </div>
                  <div className="space-y-1">
                    <Label>Dispatched through</Label>
                    <Input value={printFields.dispatched_through} onChange={e => setPrintFields(f => ({ ...f, dispatched_through: e.target.value }))} placeholder="Carrier / transporter" />
                  </div>
                  <div className="space-y-1">
                    <Label>Destination</Label>
                    <Input value={printFields.destination} onChange={e => setPrintFields(f => ({ ...f, destination: e.target.value }))} placeholder="Destination city" />
                  </div>
                  <div className="space-y-1">
                    <Label>Terms of Delivery</Label>
                    <Input value={printFields.terms_of_delivery} onChange={e => setPrintFields(f => ({ ...f, terms_of_delivery: e.target.value }))} placeholder="e.g. Ex-Works" />
                  </div>
                </div>
              </div>

              {/* Order / Doc reference fields */}
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">References</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Delivery Note</Label>
                    <Input value={printFields.delivery_note} onChange={e => setPrintFields(f => ({ ...f, delivery_note: e.target.value }))} placeholder="Delivery note no." />
                  </div>
                  <div className="space-y-1">
                    <Label>Delivery Note Date</Label>
                    <Input value={printFields.delivery_note_date} onChange={e => setPrintFields(f => ({ ...f, delivery_note_date: e.target.value }))} placeholder="dd-mm-yyyy" />
                  </div>
                  <div className="space-y-1">
                    <Label>Reference No. &amp; Date</Label>
                    <Input value={printFields.reference_no} onChange={e => setPrintFields(f => ({ ...f, reference_no: e.target.value }))} placeholder="Ref no. &amp; date" />
                  </div>
                  <div className="space-y-1">
                    <Label>Other References</Label>
                    <Input value={printFields.other_references} onChange={e => setPrintFields(f => ({ ...f, other_references: e.target.value }))} placeholder="Other ref" />
                  </div>
                  <div className="space-y-1">
                    <Label>Buyer's Order No.</Label>
                    <Input value={printFields.buyer_order_no} onChange={e => setPrintFields(f => ({ ...f, buyer_order_no: e.target.value }))} placeholder="PO number" />
                  </div>
                  <div className="space-y-1">
                    <Label>Buyer Order Dated</Label>
                    <Input value={printFields.buyer_order_date} onChange={e => setPrintFields(f => ({ ...f, buyer_order_date: e.target.value }))} placeholder="dd-mm-yyyy" />
                  </div>
                  <div className="space-y-1">
                    <Label>Dispatch Doc No.</Label>
                    <Input value={printFields.dispatch_doc_no} onChange={e => setPrintFields(f => ({ ...f, dispatch_doc_no: e.target.value }))} placeholder="Dispatch doc no." />
                  </div>
                </div>
              </div>

              {/* Payment & delivery */}
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Payment &amp; Delivery</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Payment Mode</Label>
                    <select
                      value={printFields.payment_mode}
                      onChange={e => setPrintFields(f => ({ ...f, payment_mode: e.target.value }))}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm"
                    >
                      <option value="Cash">Cash</option>
                      <option value="UPI">UPI</option>
                      <option value="NEFT">NEFT</option>
                      <option value="RTGS">RTGS</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>Delivery Address</Label>
                    <Input value={printFields.delivery_address} onChange={e => setPrintFields(f => ({ ...f, delivery_address: e.target.value }))} placeholder="Full delivery address" />
                  </div>
                </div>
              </div>

            </div>

            <div className="flex justify-end gap-3 p-5 border-t">
              <Button variant="outline" onClick={() => setPrintDialogInv(null)}>Cancel</Button>
              <Button variant="outline" onClick={() => handlePrintWithFields(false)} disabled={printSaving}>
                <Printer className="mr-2 h-4 w-4" /> Print only
              </Button>
              <Button onClick={() => handlePrintWithFields(true)} disabled={printSaving}>
                {printSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Printer className="mr-2 h-4 w-4" />}
                Save & Print
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
