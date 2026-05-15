import React from 'react';
import { format } from 'date-fns';

type SalesBillPrintProps = {
	invoice: any;
	items: any[];
	customer: any;
	paymentMode?: string;
	taxType?: 'IGST' | 'CGST_SGST';
	ewayBillNo?: string;
};

export const SalesBillPrint = React.forwardRef<HTMLDivElement, SalesBillPrintProps>(({ invoice, items, customer, paymentMode, taxType = 'CGST_SGST', ewayBillNo }, ref) => {
	if (!invoice) return null;

	const _paymentMode = paymentMode || 'CASH';
	const totalGst = Number(invoice.total_gst) || 0;

	return (
		<div ref={ref} className="bg-white text-black p-2 font-mono w-full max-w-[80mm] mx-auto box-border text-[11px] leading-tight">
			{/* Header Section */}
			<div className="text-center mb-2">
				<h1 className="text-xl font-extrabold uppercase mb-1">
					ASWIN ASSOCIATES
				</h1>
				<p className="text-[10px] uppercase font-medium">
					19, Abdul Kalam Nagar, Karamanikuppam, Nellikuppam, Cuddalore 607109.
				</p>
				<p className="font-bold text-[10px] mt-1">Phone : 9095229609 / +91 63825 97244</p>
				<p className="font-bold text-[10px]">Email : aswinassociates75@gmail.com</p>
				<p className="font-bold text-[10px]">GST No. 33CMBPC7845Q1ZO</p>
			</div>

			<div className="border-t border-dashed border-black my-1"></div>

			{/* Bill Details */}
			<div className="flex justify-between items-start my-2 text-[10px]">
				<div className="flex-1 pr-1">
					<p>To : {customer?.name || 'Cash'}</p>
					{customer?.phone && <p>{customer.phone}</p>}
				</div>
				<div className="flex-1 text-right pl-1">
					<p>Date : {format(new Date(invoice.bill_date || invoice.created_at), 'dd-MM-yyyy')}</p>
					<p>Inv : {invoice.invoice_no}</p>
					{ewayBillNo && <p>Eway : {ewayBillNo}</p>}
				</div>
			</div>

			<div className="border-t border-dashed border-black my-1"></div>

			{/* Items Table */}
			<table className="w-full text-left text-[10px] mb-2 border-collapse">
				<thead>
					<tr>
						<th className="font-normal w-[10%] pb-1">SNo</th>
						<th className="font-normal w-[40%] pb-1">Item Name</th>
						<th className="font-normal w-[15%] text-right pb-1">Qty</th>
						<th className="font-normal w-[15%] text-right pb-1">Rate</th>
						<th className="font-normal w-[20%] text-right pb-1">Amount</th>
					</tr>
				</thead>
				<tbody>
					<tr>
						<td colSpan={5}>
							<div className="border-t border-dashed border-black w-full mb-1"></div>
						</td>
					</tr>
					{items.map((item, index) => {
						const amount = Number(item.total_taxable).toFixed(2);
						return (
							<tr key={item.id || index} className="align-top">
								<td className="pt-1">{index + 1}</td>
								<td className="pt-1 font-semibold break-words pr-1">{item.products?.name}</td>
								<td className="pt-1 text-right">{Number(item.qty).toFixed(2)}</td>
								<td className="pt-1 text-right">{(Number(item.total_taxable) / Number(item.qty)).toFixed(2)}</td>
								<td className="pt-1 text-right font-bold">{amount}</td>
							</tr>
						);
					})}
				</tbody>
			</table>

			<div className="border-t border-dashed border-black my-1"></div>

			{/* Totals Section */}
			<div className="flex justify-between items-center my-1 text-[10px]">
				<div>
					<p>Total Qty : {items.reduce((acc, curr) => acc + Number(curr.qty), 0).toFixed(2)}</p>
					<p>Total Items : {items.length}</p>
				</div>
				<div className="text-right">
					<p>Sub Total : {Number(invoice.total_taxable).toFixed(2)}</p>
					{taxType === 'IGST' ? (
						<p>IGST : {totalGst.toFixed(2)}</p>
					) : (
						<>
							<p>CGST : {(totalGst / 2).toFixed(2)}</p>
							<p>SGST : {(totalGst / 2).toFixed(2)}</p>
						</>
					)}
					<p>RoundOff : 0.00</p>
				</div>
			</div>

			<div className="border-t border-dashed border-black my-1"></div>

			<div className="flex justify-between items-center my-2">
				<span className="font-extrabold text-[12px]">TOTAL AMT :</span>
				<span className="font-extrabold text-[14px]">{Number(invoice.total_amount).toFixed(2)}</span>
			</div>

			<div className="border-t border-dashed border-black my-1"></div>
			
			<div className="flex justify-between items-center my-2 text-[10px]">
				<span className="font-bold">Payment Mode :</span>
				<span className="font-bold">{_paymentMode}</span>
			</div>

			<div className="border-t border-dashed border-black my-1"></div>

			{/* Footer banner */}
			<div className="mt-4 text-center text-[10px] font-bold">
				<p>Pl check the items and balance</p>
				<p>before leaving the counter</p>
				<p className="mt-2 text-[12px]">Thank You!!! Visit Again!!!</p>
			</div>
		</div>
	);
});

SalesBillPrint.displayName = 'SalesBillPrint';
