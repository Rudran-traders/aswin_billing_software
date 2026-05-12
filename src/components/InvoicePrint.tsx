import React from 'react';
import { format } from 'date-fns';
import { numberToWords, invoiceNumberToWords } from '@/lib/utils';

type InvoicePrintProps = {
	invoice: any;
	items: any[];
	customer: any;
	paymentMode?: string;
	taxType?: 'IGST' | 'CGST_SGST';
	deliveryAddress?: string;
	ewayBillNo?: string;
	vehicleNo?: string;
};

export const InvoicePrint = React.forwardRef<HTMLDivElement, InvoicePrintProps>(({ invoice, items, customer, paymentMode, taxType = 'CGST_SGST', deliveryAddress, ewayBillNo, vehicleNo }, ref) => {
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
		const hsn: string = item.products?.hsn_code ?? '';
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
		<div ref={ref} className="bg-white text-black font-sans w-full max-w-[210mm] mx-auto box-border" style={{ fontSize: '13px' }}>
			{/*
			  Outer table: <thead> contains company header so it repeats on every printed page.
			  <tbody> contains all content sections.
			*/}
			<table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
				{/* ── REPEATING PAGE HEADER ── */}
				<thead>
					<tr>
						<td style={{ padding: '16px 24px 8px' }}>
							<div style={{ textAlign: 'center', borderBottom: '2px solid #000', paddingBottom: '12px', marginBottom: '4px' }}>
								<div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '6px' }}>
									<div style={{ textAlign: 'left', fontSize: '11px', fontWeight: 'bold', width: '33%' }}>
										GST No. 33MDCPS8294P1ZD
									</div>
									<div style={{ width: '33%', textAlign: 'center' }}>
										<span style={{ background: '#000', color: 'white', padding: '2px 14px', fontWeight: 'bold', borderRadius: '2px', display: 'inline-block', textTransform: 'uppercase', fontSize: '14px' }}>
											Tax Invoice
										</span>
									</div>
									<div style={{ textAlign: 'right', fontSize: '11px', fontWeight: 'bold', width: '33%', color: '#000' }}>
										PHONE : 7395818283<br />
										EMAIL: <span style={{ textTransform: 'none' }}>rudrantraders46@gmail.com</span>
									</div>
								</div>
								<h1 style={{ fontSize: '28px', fontWeight: '900', color: '#000', textTransform: 'uppercase', letterSpacing: '2px', margin: '4px 0 6px' }}>
									RUDRAN TRADERS
								</h1>
								<div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '12px', fontWeight: 'bold', marginBottom: '6px' }}>
									<span style={{ textTransform: 'uppercase', color: '#000', fontSize: '13px' }}>CEMENTS, STEELS</span>
									<span style={{ color: '#000', fontSize: '13px' }}>|</span>
									<span style={{ textTransform: 'uppercase', color: '#000', fontSize: '13px' }}>AAC BLOCKS</span>
									<span style={{ color: '#000', fontSize: '13px' }}>|</span>
									<span style={{ fontSize: '10px', color: '#000', lineHeight: '1.3', textAlign: 'left' }}>
										Lighter<br />Stronger<br />Superior
									</span>
								</div>
								<p style={{ fontSize: '11px', textTransform: 'uppercase', fontWeight: '500', color: '#000', margin: 0 }}>
									No : 337,377/A Nellikuppam Main Road Karamanikuppam , Cuddalore 607 105.
								</p>
							</div>
						</td>
					</tr>
				</thead>

				<tbody>
					{/* ── INVOICE DETAILS GRID ── */}
					<tr>
						<td style={{ padding: '0 24px 16px' }}>
							<table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #1e293b' }}>
								<tbody>
									<tr>
										<td style={{ border: '1px solid #1e293b', padding: '8px', verticalAlign: 'top', width: '50%', minHeight: '90px' }}>
											<div style={{ fontWeight: 'bold', fontSize: '11px', marginBottom: '4px' }}>To</div>
											<div style={{ marginLeft: '12px', fontWeight: '600', fontSize: '13px' }}>
												<div>{customer?.name || ''}</div>
												{customer?.phone && <div>Ph: {customer.phone}</div>}
												{deliveryAddress && <div style={{ fontWeight: '500', fontSize: '12px', marginTop: '2px' }}>{deliveryAddress}</div>}
											</div>
										</td>
										<td style={{ verticalAlign: 'top', width: '50%' }}>
											<table style={{ width: '100%', borderCollapse: 'collapse' }}>
												<tbody>
													<tr>
														<td style={{ border: '1px solid #1e293b', padding: '6px', width: '67%', fontSize: '13px' }}>
															<div>INVOICE NO. : <strong>GST-{invoice.invoice_no}</strong></div>
															<div style={{ marginTop: '2px' }}>EWAY BILL NO. : <strong>{ewayBillNo || ''}</strong></div>
														</td>
														<td style={{ border: '1px solid #1e293b', padding: '6px', width: '33%', fontSize: '13px' }}>
															Date : <strong>{format(new Date(invoice.bill_date || invoice.created_at), 'dd-MM-yyyy')}</strong>
														</td>
													</tr>
													<tr>
														<td colSpan={2} style={{ border: '1px solid #1e293b', padding: '6px', background: '#f8fafc', fontSize: '13px' }}>
															Mode of Payment : <strong>{paymentMode || 'CASH / CREDIT'}</strong>
														</td>
													</tr>
													<tr>
														<td colSpan={2} style={{ border: '1px solid #1e293b', padding: '6px', fontSize: '13px' }}>
															Vehicle No. : <strong>{vehicleNo || ''}</strong>
														</td>
													</tr>
													<tr>
														<td colSpan={2} style={{ border: '1px solid #1e293b', padding: '6px', minHeight: '36px', fontSize: '13px' }}>
															Delivery Address : <strong>{deliveryAddress || ''}</strong>
														</td>
													</tr>
												</tbody>
											</table>
										</td>
									</tr>
									<tr>
										<td style={{ border: '1px solid #1e293b', padding: '6px', fontSize: '13px' }}>
											Party's GST No. : <strong style={{ marginLeft: '8px' }}>{customer?.gstin || ''}</strong>
										</td>
										<td style={{ border: '1px solid #1e293b', padding: '6px' }}></td>
									</tr>
								</tbody>
							</table>
						</td>
					</tr>

					{/* ── ITEMS TABLE ── */}
					<tr>
						<td style={{ padding: '0 24px 16px' }}>
							<table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #1e293b', fontSize: '13px' }}>
								<thead style={{ background: '#f1f5f9' }}>
									<tr>
										<th style={{ border: '1px solid #1e293b', padding: '6px', width: '5%', fontWeight: 'bold', color: '#000', textAlign: 'center' }}>Sl<br />No.</th>
										<th style={{ border: '1px solid #1e293b', padding: '6px', width: '43%', fontWeight: 'bold', color: '#000', textAlign: 'left' }}>Particulars</th>
										<th style={{ border: '1px solid #1e293b', padding: '6px', width: '10%', fontWeight: 'bold', color: '#000', textAlign: 'center' }}>HSN</th>
										<th style={{ border: '1px solid #1e293b', padding: '6px', width: '10%', fontWeight: 'bold', color: '#000', textAlign: 'center' }}>Qty</th>
										<th style={{ border: '1px solid #1e293b', padding: '6px', width: '15%', fontWeight: 'bold', color: '#000', textAlign: 'right' }}>Rate (Rs.)</th>
										<th style={{ border: '1px solid #1e293b', padding: '6px', width: '17%', fontWeight: 'bold', color: '#000', textAlign: 'right' }}>Amount (Rs.)</th>
									</tr>
								</thead>
								<tbody>
									{items.map((item, index) => (
										<tr key={item.id || index} style={{ verticalAlign: 'top' }}>
											<td style={{ border: '1px solid #1e293b', padding: '6px', textAlign: 'center' }}>{index + 1}</td>
											<td style={{ border: '1px solid #1e293b', padding: '6px', fontWeight: '600' }}>{item.products?.name}</td>
											<td style={{ border: '1px solid #1e293b', padding: '6px', textAlign: 'center', fontSize: '11px' }}>{item.products?.hsn_code}</td>
											<td style={{ border: '1px solid #1e293b', padding: '6px', textAlign: 'center', fontWeight: 'bold' }}>{item.qty} {item.products?.unit}</td>
											<td style={{ border: '1px solid #1e293b', padding: '6px', textAlign: 'right' }}>{(Number(item.total_taxable) / Number(item.qty)).toFixed(2)}</td>
											<td style={{ border: '1px solid #1e293b', padding: '6px', textAlign: 'right', fontWeight: 'bold' }}>{Number(item.total_taxable).toFixed(2)}</td>
										</tr>
									))}
								</tbody>
							</table>
						</td>
					</tr>

					{/* ── FOOTER (bank details + totals) — kept together, no page break inside ── */}
					<tr style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}>
						<td style={{ padding: '0 24px 16px' }}>
							<table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #1e293b', breakInside: 'avoid', pageBreakInside: 'avoid' }}>
								<tbody>
									<tr>
										{/* Left: bank details + amount in words */}
										<td style={{ border: '1px solid #1e293b', padding: '14px', verticalAlign: 'top', width: '50%', fontSize: '13px' }}>
											<table style={{ borderCollapse: 'collapse' }}>
												<tbody>
													<tr>
														<td style={{ color: '#000', fontWeight: 'bold', paddingRight: '8px', paddingBottom: '4px' }}>BANK</td>
														<td style={{ paddingBottom: '4px' }}>: HDFC Bank</td>
													</tr>
													<tr>
														<td style={{ color: '#000', fontWeight: 'bold', paddingRight: '8px', paddingBottom: '4px' }}>Branch</td>
														<td style={{ paddingBottom: '4px' }}>: Cuddalore</td>
													</tr>
													<tr>
														<td style={{ color: '#000', fontWeight: 'bold', paddingRight: '8px', paddingBottom: '4px' }}>AC No</td>
														<td style={{ paddingBottom: '4px' }}>: 50200107924580</td>
													</tr>
													<tr>
														<td style={{ color: '#000', fontWeight: 'bold', paddingRight: '8px' }}>IFSC</td>
														<td>: HDFC0001060</td>
													</tr>
												</tbody>
											</table>
											<div style={{ marginTop: '24px' }}>
												<p style={{ fontSize: '11px', color: '#000', marginBottom: '4px' }}>Rupees in words :</p>
												<p style={{ borderBottom: '1px dotted #000', paddingBottom: '4px', fontWeight: 'bold', color: '#000', textTransform: 'uppercase', fontSize: '12px' }}>
													{numberToWords(roundedAmount)}
												</p>
											</div>
										</td>

										{/* Right: totals */}
										<td style={{ verticalAlign: 'top', width: '50%' }}>
											<table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
												<tbody>
													<tr>
														<td style={{ border: '1px solid #1e293b', padding: '6px' }}>Gross Amount</td>
														<td style={{ border: '1px solid #1e293b', padding: '6px', textAlign: 'right', fontWeight: 'bold' }}>{totalTaxable.toFixed(2)}</td>
													</tr>
													{taxType === 'IGST' ? (
														<tr>
															<td style={{ border: '1px solid #1e293b', padding: '6px' }}>Add IGST</td>
															<td style={{ border: '1px solid #1e293b', padding: '6px', textAlign: 'right' }}>{validTotalGst.toFixed(2)}</td>
														</tr>
													) : (
														<>
															<tr>
																<td style={{ border: '1px solid #1e293b', padding: '6px' }}>Add CGST</td>
																<td style={{ border: '1px solid #1e293b', padding: '6px', textAlign: 'right' }}>{(validTotalGst / 2).toFixed(2)}</td>
															</tr>
															<tr>
																<td style={{ border: '1px solid #1e293b', padding: '6px' }}>Add SGST</td>
																<td style={{ border: '1px solid #1e293b', padding: '6px', textAlign: 'right' }}>{(validTotalGst / 2).toFixed(2)}</td>
															</tr>
														</>
													)}
													<tr>
														<td style={{ border: '1px solid #1e293b', padding: '6px' }}>Rounded off</td>
														<td style={{ border: '1px solid #1e293b', padding: '6px', textAlign: 'right' }}>{roundOff >= 0 ? '+' : ''}{roundOff.toFixed(2)}</td>
													</tr>
													<tr style={{ background: '#e5e7eb' }}>
														<td style={{ border: '1px solid #1e293b', padding: '6px', fontWeight: '900', color: '#000' }}>Total Amount</td>
														<td style={{ border: '1px solid #1e293b', padding: '6px', textAlign: 'right', fontWeight: '900', fontSize: '15px', color: '#000' }}>Rs. {roundedAmount.toFixed(2)}</td>
													</tr>
													<tr>
														<td colSpan={2} style={{ border: '1px solid #1e293b', padding: '28px 8px 8px', textAlign: 'center' }}>
															<div style={{ fontWeight: 'bold', color: '#000', marginBottom: '24px' }}>For RUDRAN TRADERS</div>
															<div style={{ fontSize: '11px', borderTop: '1px solid #000', paddingTop: '4px' }}>Authorised Signatory</div>
														</td>
													</tr>
												</tbody>
											</table>
										</td>
									</tr>
								</tbody>
							</table>
						</td>
					</tr>

					{/* Footer accent bar */}
					<tr>
						<td style={{ padding: '4px 24px 16px' }}>
							<div style={{ height: '8px', background: '#000', borderRadius: '2px', opacity: 0.15 }}></div>
						</td>
					</tr>
				</tbody>
			</table>
		</div>
	);
});

InvoicePrint.displayName = 'InvoicePrint';
