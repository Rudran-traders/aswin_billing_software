import React from 'react';
import { format } from 'date-fns';
import { invoiceNumberToWords } from '@/lib/utils';

type InvoicePrintProps = {
	invoice: any;
	items: any[];
	customer: any;
	paymentMode?: string;
	taxType?: 'IGST' | 'CGST_SGST';
	deliveryAddress?: string;
	ewayBillNo?: string;
	vehicleNo?: string;
	// Temporary print-time fields
	irn?: string;
	ackNo?: string;
	ackDate?: string;
	deliveryNote?: string;
	referenceNo?: string;
	otherReferences?: string;
	buyerOrderNo?: string;
	buyerOrderDate?: string;
	dispatchDocNo?: string;
	deliveryNoteDate?: string;
	dispatchedThrough?: string;
	destination?: string;
	lrRrNo?: string;
	termsOfDelivery?: string;
};

function thStyle(overrides: React.CSSProperties = {}): React.CSSProperties {
  return { border: '1px solid #000', padding: '4px 6px', fontWeight: 'bold', color: '#000', ...overrides };
}

function tdStyle(overrides: React.CSSProperties = {}): React.CSSProperties {
  return { border: '1px solid #000', padding: '4px 6px', verticalAlign: 'top', ...overrides };
}

export const InvoicePrint = React.forwardRef<HTMLDivElement, InvoicePrintProps>(({ invoice, items, customer, paymentMode, taxType = 'CGST_SGST', deliveryAddress, ewayBillNo, vehicleNo, irn, ackNo, ackDate, deliveryNote, referenceNo, otherReferences, buyerOrderNo, buyerOrderDate, dispatchDocNo, deliveryNoteDate, dispatchedThrough, destination, lrRrNo, termsOfDelivery }, ref) => {
	if (!invoice) return null;

	const validTotalGst = Number(invoice.total_gst ?? invoice.tax_summary?.total_gst ?? 0);
	const totalTaxable = Number(invoice.total_taxable ?? invoice.tax_summary?.total_taxable ?? 0);
	const totalAmount = Number(invoice.total_amount);
	const roundedAmount = Math.round(totalAmount);
	const roundOff = roundedAmount - totalAmount;

	// CGST / SGST split
	const cgst = taxType === 'IGST' ? 0 : validTotalGst / 2;
	const sgst = taxType === 'IGST' ? 0 : validTotalGst / 2;
	const igst = taxType === 'IGST' ? validTotalGst : 0;

	// HSN/SAC aggregation for summary table
	type HsnRow = { hsn: string; taxable: number; gstRate: number; cgst: number; sgst: number; igst: number };
	const hsnMap: Record<string, HsnRow> = {};
	for (const item of items) {
		const hsn: string = item.products?.hsn_code || 'NO-HSN';
		const gstRate: number = Number(item.products?.gst_rate ?? 0);
		const taxable: number = Number(item.total_taxable ?? 0);
		const itemGst: number = Number(item.total_gst ?? 0);
		if (!hsnMap[hsn]) {
			hsnMap[hsn] = { hsn, taxable: 0, gstRate, cgst: 0, sgst: 0, igst: 0 };
		}
		hsnMap[hsn].taxable += taxable;
		if (taxType === 'IGST') {
			hsnMap[hsn].igst += itemGst;
		} else {
			hsnMap[hsn].cgst += itemGst / 2;
			hsnMap[hsn].sgst += itemGst / 2;
		}
	}
	const hsnRows = Object.values(hsnMap);

	// Total qty (for items table footer)
	const totalQty = items.reduce((sum, item) => sum + Number(item.qty ?? 0), 0);
	const qtyUnit = items[0]?.products?.unit ?? '';

	// Amount in words (INR prefix, rounded)
	const amountWords = invoiceNumberToWords(roundedAmount);
	const taxWords = invoiceNumberToWords(Math.round(validTotalGst));

  return (
    <div
      ref={ref}
      className="bg-white text-black w-full mx-auto box-border"
      style={{ fontFamily: 'Arial, sans-serif', fontSize: '11px', maxWidth: '210mm' }}
    >
      <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #000' }}>

        {/* ══ SECTION 1: Header row — Title + e-Invoice label ══ */}
        <thead>
          <tr>
            <td colSpan={2} style={{ borderBottom: '1px solid #000', padding: '4px 8px', textAlign: 'center', fontSize: '13px', fontWeight: 'bold', position: 'relative' }}>
              Tax Invoice
              <span style={{ position: 'absolute', right: '8px', top: '4px', fontSize: '11px', fontWeight: 'normal' }}>
                e-Invoice
              </span>
            </td>
          </tr>
        </thead>

        <tbody>
          {/* ══ SECTION 2: IRN / Ack row ══ */}
          <tr>
            <td colSpan={2} style={{ borderBottom: '1px solid #000', padding: '3px 8px', fontSize: '10px' }}>
              <div>IRN : <span style={{ letterSpacing: '0.5px' }}>{irn || ''}</span></div>
              <div style={{ display: 'flex', gap: '40px', marginTop: '2px' }}>
                <span>Ack No. : {ackNo || ''}</span>
                <span>Ack Date : {ackDate || ''}</span>
              </div>
            </td>
          </tr>

          {/* ══ SECTION 3: Seller / Consignee / Buyer  +  12-field Metadata Grid ══ */}
          <tr>
            {/* LEFT: Party blocks */}
            <td style={{ borderRight: '1px solid #000', borderBottom: '1px solid #000', verticalAlign: 'top', width: '48%', padding: 0 }}>

              {/* Seller block */}
              <div style={{ padding: '6px 8px', borderBottom: '1px solid #000' }}>
                <div style={{ fontWeight: 'bold', fontSize: '12px' }}>ASWIN ASSOCIATES</div>
                <div>19, Abdul Kalam Nagar, Karamanikuppam, Nellikuppam, Cuddalore</div>
                <div>Tamil Nadu - 607109</div>
                <div>GSTIN/UIN : <strong>33CMBPC7845Q1ZO</strong></div>
                <div>State Name : Tamil Nadu, Code : 33</div>
                <div>Mob No. : 9095229609 / +91 63825 97244</div>
                <div>E-Mail : aswinassociates75@gmail.com</div>
              </div>

              {/* Consignee block — always same as buyer */}
              <div style={{ padding: '6px 8px', borderBottom: '1px solid #000' }}>
                <div style={{ fontSize: '10px', color: '#444', marginBottom: '2px' }}>Consignee (Ship to)</div>
                <div style={{ fontWeight: 'bold' }}>{customer?.name || ''}</div>
                {deliveryAddress && <div>{deliveryAddress}</div>}
                {customer?.gstin && <div>GSTIN/UIN : <strong>{customer.gstin}</strong></div>}
                <div>State Name : Tamil Nadu, Code : 33</div>
              </div>

              {/* Buyer block */}
              <div style={{ padding: '6px 8px' }}>
                <div style={{ fontSize: '10px', color: '#444', marginBottom: '2px' }}>Buyer (Bill to)</div>
                <div style={{ fontWeight: 'bold' }}>{customer?.name || ''}</div>
                {customer?.phone && <div>Ph: {customer.phone}</div>}
                {deliveryAddress && <div>{deliveryAddress}</div>}
                {customer?.gstin && <div>GSTIN/UIN : <strong>{customer.gstin}</strong></div>}
                <div>State Name : Tamil Nadu, Code : 33</div>
              </div>
            </td>

            {/* RIGHT: 12-field metadata grid */}
            <td style={{ borderBottom: '1px solid #000', verticalAlign: 'top', width: '52%', padding: 0 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', height: '100%' }}>
                <tbody>
                  <tr>
                    <td style={{ border: '1px solid #000', padding: '4px 6px', width: '50%' }}>
                      <div style={{ fontSize: '9px', color: '#555' }}>Invoice No.</div>
                      <div style={{ fontWeight: 'bold' }}>GST-{invoice.invoice_no ?? invoice.gst_invoice_no ?? ''}</div>
                    </td>
                    <td style={{ border: '1px solid #000', padding: '4px 6px' }}>
                      <div style={{ fontSize: '9px', color: '#555' }}>e-Way Bill No.</div>
                      <div style={{ fontWeight: 'bold' }}>{ewayBillNo || ''}</div>
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={2} style={{ border: '1px solid #000', padding: '4px 6px' }}>
                      <div style={{ fontSize: '9px', color: '#555' }}>Dated</div>
                      <div style={{ fontWeight: 'bold' }}>
                        {invoice.bill_date
                          ? format(new Date(invoice.bill_date), 'dd-MMM-yy')
                          : invoice.created_at
                            ? format(new Date(invoice.created_at), 'dd-MMM-yy')
                            : ''}
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td style={{ border: '1px solid #000', padding: '4px 6px' }}>
                      <div style={{ fontSize: '9px', color: '#555' }}>Delivery Note</div>
                      <div style={{ fontWeight: 'bold' }}>{deliveryNote || <>&nbsp;</>}</div>
                    </td>
                    <td style={{ border: '1px solid #000', padding: '4px 6px' }}>
                      <div style={{ fontSize: '9px', color: '#555' }}>Mode/Terms of Payment</div>
                      <div style={{ fontWeight: 'bold' }}>{paymentMode || ''}</div>
                    </td>
                  </tr>
                  <tr>
                    <td style={{ border: '1px solid #000', padding: '4px 6px' }}>
                      <div style={{ fontSize: '9px', color: '#555' }}>Reference No. &amp; Date</div>
                      <div style={{ fontWeight: 'bold' }}>{referenceNo || <>&nbsp;</>}</div>
                    </td>
                    <td style={{ border: '1px solid #000', padding: '4px 6px' }}>
                      <div style={{ fontSize: '9px', color: '#555' }}>Other References</div>
                      <div style={{ fontWeight: 'bold' }}>{otherReferences || <>&nbsp;</>}</div>
                    </td>
                  </tr>
                  <tr>
                    <td style={{ border: '1px solid #000', padding: '4px 6px' }}>
                      <div style={{ fontSize: '9px', color: '#555' }}>Buyer's Order No.</div>
                      <div style={{ fontWeight: 'bold' }}>{buyerOrderNo || <>&nbsp;</>}</div>
                    </td>
                    <td style={{ border: '1px solid #000', padding: '4px 6px' }}>
                      <div style={{ fontSize: '9px', color: '#555' }}>Dated</div>
                      <div style={{ fontWeight: 'bold' }}>{buyerOrderDate || <>&nbsp;</>}</div>
                    </td>
                  </tr>
                  <tr>
                    <td style={{ border: '1px solid #000', padding: '4px 6px' }}>
                      <div style={{ fontSize: '9px', color: '#555' }}>Dispatch Doc No.</div>
                      <div style={{ fontWeight: 'bold' }}>{dispatchDocNo || <>&nbsp;</>}</div>
                    </td>
                    <td style={{ border: '1px solid #000', padding: '4px 6px' }}>
                      <div style={{ fontSize: '9px', color: '#555' }}>Delivery Note Date</div>
                      <div style={{ fontWeight: 'bold' }}>{deliveryNoteDate || <>&nbsp;</>}</div>
                    </td>
                  </tr>
                  <tr>
                    <td style={{ border: '1px solid #000', padding: '4px 6px' }}>
                      <div style={{ fontSize: '9px', color: '#555' }}>Dispatched through</div>
                      <div style={{ fontWeight: 'bold' }}>{dispatchedThrough || <>&nbsp;</>}</div>
                    </td>
                    <td style={{ border: '1px solid #000', padding: '4px 6px' }}>
                      <div style={{ fontSize: '9px', color: '#555' }}>Destination</div>
                      <div style={{ fontWeight: 'bold' }}>{destination || <>&nbsp;</>}</div>
                    </td>
                  </tr>
                  <tr>
                    <td style={{ border: '1px solid #000', padding: '4px 6px' }}>
                      <div style={{ fontSize: '9px', color: '#555' }}>Bill of Lading/LR-RR No.</div>
                      <div style={{ fontWeight: 'bold' }}>{lrRrNo || <>&nbsp;</>}</div>
                    </td>
                    <td style={{ border: '1px solid #000', padding: '4px 6px' }}>
                      <div style={{ fontSize: '9px', color: '#555' }}>Motor Vehicle No.</div>
                      <div style={{ fontWeight: 'bold' }}>{vehicleNo || ''}</div>
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={2} style={{ border: '1px solid #000', padding: '4px 6px' }}>
                      <div style={{ fontSize: '9px', color: '#555' }}>Terms of Delivery</div>
                      <div style={{ fontWeight: 'bold' }}>{termsOfDelivery || <>&nbsp;</>}</div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </td>
          </tr>

          {/* ══ SECTION 4: Line Items Table ══ */}
          <tr>
            <td colSpan={2} style={{ padding: 0 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', borderBottom: '1px solid #000' }}>
                <thead style={{ background: '#f5f5f5' }}>
                  <tr>
                    <th style={thStyle({ width: '4%', textAlign: 'center' })}>SI<br />No.</th>
                    <th style={thStyle({ width: '32%', textAlign: 'left' })}>Description of Goods</th>
                    <th style={thStyle({ width: '10%', textAlign: 'center' })}>HSN/SAC</th>
                    <th style={thStyle({ width: '10%', textAlign: 'center' })}>Quantity</th>
                    <th style={thStyle({ width: '12%', textAlign: 'right' })}>Rate<br />(Incl. of Tax)</th>
                    <th style={thStyle({ width: '12%', textAlign: 'right' })}>Rate</th>
                    <th style={thStyle({ width: '8%', textAlign: 'center' })}>per</th>
                    <th style={thStyle({ width: '12%', textAlign: 'right' })}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, index) => {
                    const qty = Number(item.qty ?? 0);
                    const taxable = Number(item.total_taxable ?? 0);
                    const gstRate = Number(item.products?.gst_rate ?? 0);
                    const baseRate = qty > 0 ? taxable / qty : 0;
                    const inclRate = gstRate > 0 ? baseRate * (1 + gstRate / 100) : baseRate;
                    return (
                      <tr key={item.id || index}>
                        <td style={tdStyle({ textAlign: 'center' })}>{index + 1}</td>
                        <td style={tdStyle({ fontWeight: '600' })}>{item.products?.name ?? ''}</td>
                        <td style={tdStyle({ textAlign: 'center', fontSize: '10px' })}>{item.products?.hsn_code ?? ''}</td>
                        <td style={tdStyle({ textAlign: 'center' })}>{qty} {item.products?.unit ?? ''}</td>
                        <td style={tdStyle({ textAlign: 'right' })}>{inclRate.toFixed(2)}</td>
                        <td style={tdStyle({ textAlign: 'right' })}>{baseRate.toFixed(2)}</td>
                        <td style={tdStyle({ textAlign: 'center' })}>{item.products?.unit ?? ''}</td>
                        <td style={tdStyle({ textAlign: 'right', fontWeight: 'bold' })}>{taxable.toFixed(2)}</td>
                      </tr>
                    );
                  })}

                  {/* CGST / SGST / IGST tax rows.
                      Note: hsnRows[0]?.gstRate is used for the displayed rate label.
                      For mixed-rate invoices (e.g. cement 28% + steel 18%) this row
                      will show only the first HSN's rate; the HSN/SAC summary table
                      below still breaks out each rate correctly. */}
                  {taxType === 'IGST' ? (
                    <tr>
                      <td colSpan={6} style={tdStyle({ textAlign: 'right', fontStyle: 'italic', fontWeight: 'bold' })}>
                        IGST @ {(validTotalGst > 0 && totalTaxable > 0 ? (validTotalGst / totalTaxable) * 100 : 0).toFixed(0)}%
                      </td>
                      <td style={tdStyle({ textAlign: 'right' })}>{(validTotalGst > 0 && totalTaxable > 0 ? (validTotalGst / totalTaxable) * 100 : 0).toFixed(0)} %</td>
                      <td style={tdStyle({ textAlign: 'right' })}>{igst.toFixed(2)}</td>
                    </tr>
                  ) : (
                    <>
                      <tr>
                        <td colSpan={6} style={tdStyle({ textAlign: 'right', fontStyle: 'italic', fontWeight: 'bold' })}>
                          CGST @ {hsnRows[0]?.gstRate ? (hsnRows[0].gstRate / 2).toFixed(0) : '9'}%
                        </td>
                        <td style={tdStyle({ textAlign: 'right' })}>{hsnRows[0]?.gstRate ? (hsnRows[0].gstRate / 2).toFixed(0) : '9'} %</td>
                        <td style={tdStyle({ textAlign: 'right' })}>{cgst.toFixed(2)}</td>
                      </tr>
                      <tr>
                        <td colSpan={6} style={tdStyle({ textAlign: 'right', fontStyle: 'italic', fontWeight: 'bold' })}>
                          SGST @ {hsnRows[0]?.gstRate ? (hsnRows[0].gstRate / 2).toFixed(0) : '9'}%
                        </td>
                        <td style={tdStyle({ textAlign: 'right' })}>{hsnRows[0]?.gstRate ? (hsnRows[0].gstRate / 2).toFixed(0) : '9'} %</td>
                        <td style={tdStyle({ textAlign: 'right' })}>{sgst.toFixed(2)}</td>
                      </tr>
                    </>
                  )}

                  {/* Rounded Off */}
                  <tr>
                    <td colSpan={7} style={tdStyle({ textAlign: 'right', fontStyle: 'italic', fontWeight: 'bold' })}>
                      ROUNDED OFF
                    </td>
                    <td style={tdStyle({ textAlign: 'right' })}>
                      {roundOff >= 0 ? '+' : ''}{roundOff.toFixed(2)}
                    </td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr style={{ background: '#f0f0f0' }}>
                    <td colSpan={3} style={tdStyle({ fontWeight: 'bold' })}>Total</td>
                    <td style={tdStyle({ textAlign: 'center', fontWeight: 'bold' })}>{totalQty} {qtyUnit}</td>
                    <td colSpan={3} style={tdStyle({})}></td>
                    <td style={tdStyle({ textAlign: 'right', fontWeight: 'bold' })}>&#8377; {roundedAmount.toLocaleString('en-IN')}</td>
                  </tr>
                </tfoot>
              </table>
            </td>
          </tr>

          {/* ══ SECTION 5: Amount in Words bar ══ */}
          <tr>
            <td colSpan={2} style={{ borderBottom: '1px solid #000', padding: '4px 8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span>
                  <span style={{ fontSize: '10px' }}>Amount Chargeable (in words)</span>
                  {'  '}
                  <strong>{amountWords}</strong>
                </span>
                <span style={{ fontSize: '10px' }}>E. &amp; O.E</span>
              </div>
            </td>
          </tr>

          {/* ══ SECTION 6: HSN/SAC Summary Table ══ */}
          <tr>
            <td colSpan={2} style={{ padding: 0 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', borderBottom: '1px solid #000', fontSize: '10px' }}>
                <thead style={{ background: '#f5f5f5' }}>
                  <tr>
                    <th style={thStyle({ width: '14%', textAlign: 'center' })}>HSN/SAC</th>
                    <th style={thStyle({ width: '18%', textAlign: 'right' })}>Taxable Value</th>
                    <th style={thStyle({ width: '9%', textAlign: 'right' })}>CGST<br />Rate</th>
                    <th style={thStyle({ width: '12%', textAlign: 'right' })}>CGST<br />Amount</th>
                    <th style={thStyle({ width: '9%', textAlign: 'right' })}>SGST/UTGST<br />Rate</th>
                    <th style={thStyle({ width: '12%', textAlign: 'right' })}>SGST<br />Amount</th>
                    <th style={thStyle({ width: '14%', textAlign: 'right' })}>Total Tax<br />Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {hsnRows.map((row) => (
                    <tr key={row.hsn}>
                      <td style={tdStyle({ textAlign: 'center' })}>{row.hsn}</td>
                      <td style={tdStyle({ textAlign: 'right' })}>{row.taxable.toFixed(2)}</td>
                      <td style={tdStyle({ textAlign: 'right' })}>{taxType === 'IGST' ? '-' : `${(row.gstRate / 2).toFixed(0)}%`}</td>
                      <td style={tdStyle({ textAlign: 'right' })}>{taxType === 'IGST' ? '-' : row.cgst.toFixed(2)}</td>
                      <td style={tdStyle({ textAlign: 'right' })}>{taxType === 'IGST' ? '-' : `${(row.gstRate / 2).toFixed(0)}%`}</td>
                      <td style={tdStyle({ textAlign: 'right' })}>{taxType === 'IGST' ? '-' : row.sgst.toFixed(2)}</td>
                      <td style={tdStyle({ textAlign: 'right' })}>{(row.cgst + row.sgst + row.igst).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot style={{ background: '#f0f0f0' }}>
                  <tr>
                    <td style={tdStyle({ fontWeight: 'bold' })}>Total</td>
                    <td style={tdStyle({ textAlign: 'right', fontWeight: 'bold' })}>{totalTaxable.toFixed(2)}</td>
                    <td style={tdStyle({})}></td>
                    <td style={tdStyle({ textAlign: 'right', fontWeight: 'bold' })}>{cgst.toFixed(2)}</td>
                    <td style={tdStyle({})}></td>
                    <td style={tdStyle({ textAlign: 'right', fontWeight: 'bold' })}>{sgst.toFixed(2)}</td>
                    <td style={tdStyle({ textAlign: 'right', fontWeight: 'bold' })}>{validTotalGst.toFixed(2)}</td>
                  </tr>
                </tfoot>
              </table>
            </td>
          </tr>

          {/* ══ SECTION 7: Tax Amount in Words ══ */}
          <tr>
            <td colSpan={2} style={{ borderBottom: '1px solid #000', padding: '4px 8px', fontSize: '10px' }}>
              <strong>Tax Amount (in words) : {taxWords}</strong>
            </td>
          </tr>

          {/* ══ SECTION 8: Bank Details + Authorised Signatory ══ */}
          <tr>
            <td style={{ borderRight: '1px solid #000', borderBottom: '1px solid #000', padding: '8px', verticalAlign: 'top', width: '60%' }}>
              <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>Company's Bank Details</div>
              <div>Bank Name : Indian Bank &nbsp;&nbsp; A/c No : 7784195858</div>
              <div>Branch &amp; IFS Code : Semmandalam Branch, Cuddalore / IDIB000S253</div>
            </td>
            <td style={{ borderBottom: '1px solid #000', padding: '8px', verticalAlign: 'top', textAlign: 'right' }}>
              <div style={{ fontWeight: 'bold' }}>for ASWIN ASSOCIATES</div>
              <div style={{ marginTop: '32px', fontSize: '10px', borderTop: '1px solid #000', paddingTop: '4px', display: 'inline-block' }}>
                Authorised Signatory
              </div>
            </td>
          </tr>

          {/* ══ SECTION 9: Declaration ══ */}
          <tr>
            <td colSpan={2} style={{ borderBottom: '1px solid #000', padding: '6px 8px', fontSize: '10px' }}>
              <strong>Declaration</strong><br />
              We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.
            </td>
          </tr>

          {/* ══ SECTION 10: Computer Generated footer ══ */}
          <tr>
            <td colSpan={2} style={{ padding: '4px 8px', textAlign: 'center', fontSize: '10px', fontStyle: 'italic' }}>
              This is a Computer Generated Invoice
            </td>
          </tr>

        </tbody>
      </table>
    </div>
  );
});

InvoicePrint.displayName = 'InvoicePrint';
