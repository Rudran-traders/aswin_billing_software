import React from 'react';
import { format } from 'date-fns';

type InvoicePrintProps = {
	invoice: any;
	items: any[];
	customer: any;
	paymentMode?: string;
};

export const InvoicePrint = React.forwardRef<HTMLDivElement, InvoicePrintProps>(({ invoice, items, customer, paymentMode }, ref) => {
	if (!invoice) return null;

	const validTotalGst = invoice.total_gst ?? invoice.tax_summary?.total_gst ?? 0;
	const totalCGST = validTotalGst / 2;
	const totalSGST = validTotalGst / 2;
	const totalIGST = totalCGST + totalSGST; // IGST = sum of CGST + SGST

	// The format should match the Rudran Traders memo as closely as possible
	return (
		<div ref={ref} className="bg-white text-black p-8 font-sans w-full max-w-[210mm] min-h-[297mm] mx-auto box-border" style={{ fontSize: '13px' }}>
			{/* Header Section */}
			<div className="text-center border-b-2 border-primary pb-4 mb-4">
				<div className="flex justify-between items-start mb-2">
					<div className="text-left text-xs font-bold w-1/3">
						GST No. 33MDCPS8294P1ZD
					</div>
					<div className="w-1/3 text-center">
						<span className="bg-primary text-primary-foreground px-4 py-1 font-bold rounded-sm inline-block uppercase text-base">
							Tax Invoice
						</span>
					</div>
					<div className="text-right text-[10px] sm:text-xs font-bold w-1/3 text-primary uppercase">
						Phone : 7395818283<br />
						Email: rudrantraders46@gmail.com
					</div>
				</div>

				<h1 className="text-4xl font-extrabold text-primary uppercase tracking-wider mb-1">
					RUDRAN TRADERS
				</h1>
				<div className="flex justify-center items-center gap-2 font-bold mb-2">
					<span className="uppercase text-slate-800 text-sm border border-slate-300 px-2 py-0.5">CEMENTS, STEELS</span>
					<span className="bg-blue-900 text-white px-2 py-0.5 text-sm">AAC BLOCKS</span>
					<span className="text-[10px] text-blue-900 leading-tight text-left">
						Lighter<br />Stronger<br />Superior
					</span>
				</div>
				<p className="text-xs uppercase font-medium text-slate-700 mt-1">
					No : 337,377/A Nellikuppam Main Road Karamanikuppam , Cuddalore 607 105.
				</p>
			</div>

			{/* Invoice Details Grid */}
			<div className="grid grid-cols-2 border border-slate-800 mb-6">
				<div className="border-r border-slate-800 p-2 min-h-[100px] flex flex-col">
					<p className="font-bold text-xs mb-1">To</p>
					<div className="ml-4 font-semibold text-sm">
						<p>{customer?.name || ''}</p>
						{customer?.phone && <p>Ph: {customer.phone}</p>}
					</div>
				</div>
				<div className="flex flex-col text-sm border-slate-800">
					<div className="grid grid-cols-2 border-b border-slate-800">
						<div className="p-2 border-r border-slate-800">INVOICE NO. : <span className="font-bold">{invoice.invoice_no}</span></div>
						<div className="p-2">Date : <span className="font-bold">{format(new Date(invoice.created_at), 'dd-MM-yyyy')}</span></div>
					</div>
					<div className="p-2 border-b border-slate-800 bg-slate-50">
						Mode of Payment : <span className="font-bold">{paymentMode || 'CASH / CREDIT'}</span>
					</div>
					<div className="p-2 border-b border-slate-800">
						Vehicle No. :
					</div>
					<div className="p-2 min-h-[40px]">
						Delivery Address :
					</div>
				</div>

				<div className="col-span-1 p-2 border-t border-r border-slate-800 flex items-center">
					Party's GST No. : <span className="ml-2 font-bold">{customer?.gstin || ''}</span>
				</div>
				<div className="col-span-1 border-t border-slate-800"></div>
			</div>

			{/* Items Table */}
			<table className="w-full border-collapse border border-slate-800 text-sm mb-6">
				<thead className="bg-[#eef2ff] border-b border-slate-800">
					<tr>
						<th className="border-r border-slate-800 p-2 w-[5%] font-bold text-primary">Sl<br />No.</th>
						<th className="border-r border-slate-800 p-2 w-[45%] font-bold text-primary text-left">Particulars</th>
						<th className="border-r border-slate-800 p-2 w-[10%] font-bold text-primary">HSN</th>
						<th className="border-r border-slate-800 p-2 w-[10%] font-bold text-primary">Qty</th>
						<th className="border-r border-slate-800 p-2 w-[15%] font-bold text-primary">Rate (Rs.)</th>
						<th className="p-2 w-[15%] font-bold text-primary text-right">Amount (Rs.)</th>
					</tr>
				</thead>
				<tbody>
					{items.map((item, index) => {
						return (
							<tr key={item.id || index} className="align-top">
								<td className="border-r border-slate-800 p-2 text-center h-[25px]">{index + 1}</td>
								<td className="border-r border-slate-800 p-2 font-semibold">{item.products?.name}</td>
								<td className="border-r border-slate-800 p-2 text-center text-xs">{item.products?.hsn_code}</td>
								<td className="border-r border-slate-800 p-2 text-center font-bold">{item.qty} {item.products?.unit}</td>
								<td className="border-r border-slate-800 p-2 text-right">{Number(item.unit_price).toFixed(2)}</td>
								<td className="p-2 text-right font-bold">{Number(item.total_taxable).toFixed(2)}</td>
							</tr>
						);
					})}
					{/* Fill empty space if few items */}
					{Array.from({ length: Math.max(0, 8 - items.length) }).map((_, i) => (
						<tr key={`empty-${i}`}>
							<td className="border-r border-slate-800 p-2 text-center h-[30px]"></td>
							<td className="border-r border-slate-800 p-2"></td>
							<td className="border-r border-slate-800 p-2"></td>
							<td className="border-r border-slate-800 p-2"></td>
							<td className="border-r border-slate-800 p-2"></td>
							<td className="p-2"></td>
						</tr>
					))}
				</tbody>
			</table>

			{/* Footer / Totals Section */}
			<div className="grid grid-cols-2 border border-slate-800 break-inside-avoid">
				{/* Left Footer - Bank Details */}
				<div className="border-r border-slate-800 p-4 leading-relaxed text-sm">
					<div className="grid grid-cols-[100px_1fr] gap-2 font-semibold">
						<div className="text-primary font-bold">BANK</div><div>: BANK OF BARODA</div>
						<div className="text-primary font-bold">Branch</div><div>: Cuddalore</div>
						<div className="text-primary font-bold">AC No</div><div>: 12220200000548</div>
						<div className="text-primary font-bold">IFSC</div><div>: BARB0DBCUDD</div>
					</div>

					<div className="mt-8">
						<p className="text-xs mb-1 text-slate-500">Rupees in words :</p>
						<p className="border-b border-dotted border-slate-400 pb-1 font-bold text-primary uppercase">
							{/* Could add a num-to-words convertor here for perfection, but placeholder is fine */}
							Rupees {Math.round(invoice.total_amount)} Only
						</p>
					</div>
				</div>

				{/* Right Footer - Totals calculation */}
				<div className="flex flex-col text-sm">
					<div className="grid grid-cols-2 border-b border-slate-800 p-2">
						<div>Gross Amount</div>
						<div className="text-right font-bold">{Number(invoice.total_taxable ?? invoice.tax_summary?.total_taxable ?? 0).toFixed(2)}</div>
					</div>
					<div className="grid grid-cols-2 border-b border-slate-800 p-2">
						<div>Add CGST</div>
						<div className="text-right">{totalCGST.toFixed(2)}</div>
					</div>
					<div className="grid grid-cols-2 border-b border-slate-800 p-2">
						<div>Add SGST</div>
						<div className="text-right">{totalSGST.toFixed(2)}</div>
					</div>
					<div className="grid grid-cols-2 border-b border-slate-800 p-2">
						<div>Add IGST</div>
						<div className="text-right">{totalIGST.toFixed(2)}</div>
					</div>
					<div className="grid grid-cols-2 border-b border-slate-800 p-2">
						<div>Rounded off</div>
						<div className="text-right">0.00</div>
					</div>
					<div className="grid grid-cols-2 border-b border-slate-800 p-2 bg-[#eef2ff] text-primary">
						<div className="font-extrabold">Total Amount</div>
						<div className="text-right font-extrabold text-lg">Rs. {Number(invoice.total_amount).toFixed(2)}</div>
					</div>

					<div className="flex flex-col items-center justify-end flex-grow p-4 mt-4">
						<span className="font-bold text-primary mb-8 text-center w-full block">For RUDRAN TRADERS</span>
						<span className="text-xs border-t border-slate-400 pt-1 text-center w-full block">Authorised Signatory</span>
					</div>
				</div>
			</div>

			{/* Footer banner */}
			<div className="mt-4 w-full h-4 bg-primary rounded-sm opacity-20"></div>
		</div>
	);
});

InvoicePrint.displayName = 'InvoicePrint';
