"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Loader2, FileText, Printer, Download, Receipt, User, Phone, Car, Calendar, Hash, Tag, DollarSign, CreditCard, BadgePercent, Wallet, CheckCircle2, Clock, AlertTriangle } from "lucide-react";

const fmt = (n: number) => `LKR ${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
const num = (v: any) => Number(v ?? 0) || 0;

export default function SaleViewPage() {
  const params = useParams();
  const branchId = params?.id as string;
  const saleId = params?.saleId as string;
  const [sale, setSale] = useState<any>(null);
  const [creditRec, setCreditRec] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const [saleRes, creditRes] = await Promise.all([
          fetch(`/api/expences/sales-incomes?branch_id=${branchId}`, { cache: "no-store" }),
          fetch(`/api/expences/sales-credits?branch_id=${branchId}`, { cache: "no-store" }),
        ]);
        const saleJson = await saleRes.json().catch(() => null);
        const creditJson = await creditRes.json().catch(() => null);
        const list = Array.isArray(saleJson?.data) ? saleJson.data : Array.isArray(saleJson) ? saleJson : [];
        const found = list.find((x: any) => String(x.id) === String(saleId)) || null;
        setSale(found);
        if (found) {
          const credits = Array.isArray(creditJson?.data) ? creditJson.data : Array.isArray(creditJson) ? creditJson : [];
          const bill = String(found.bill_number || found.billNumber || "").trim().toLowerCase();
          const byId = credits.find((c: any) => String(c.sales_income_id) === String(found.id));
          const byBill = bill && bill !== "-" ? credits.find((c: any) => String(c.bill_number || "").trim().toLowerCase() === bill) : null;
          setCreditRec(byId || byBill || null);
        }
      } catch {} finally { setLoading(false); }
    };
    if (branchId && saleId) load();
  }, [branchId, saleId]);

  const handlePrint = () => window.print();

  const handlePDF = async () => {
    if (!sale) return;
    setDownloading(true);
    try {
      // @ts-ignore
      const jspdfMod = await import("jspdf");
      const jsPDF = jspdfMod.jsPDF;
      const doc = new jsPDF("p", "mm", "a4");
      const { amount, paid, credit, discount, balance, billNo } = calc;

      doc.setFillColor(7, 10, 18);
      doc.rect(0, 0, 210, 32, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold"); doc.setFontSize(16);
      doc.text("SALES INCOME RECEIPT", 14, 14);
      doc.setFont("helvetica", "normal"); doc.setFontSize(9);
      doc.text(`BRANCH #${branchId} | ID: ${sale.id} | DATE: ${String(sale.date).slice(0, 10)}`, 14, 23);
      doc.setFontSize(8);
      doc.text(`REF: SALE/${String(sale.id).padStart(6, "0")} | VERIFIED`, 140, 14);

      let y = 42;
      doc.setTextColor(0, 0, 0);
      doc.setFont("helvetica", "bold"); doc.setFontSize(10);
      doc.text("BILL NUMBER:", 14, y); doc.setFont("helvetica", "normal"); doc.text(billNo, 50, y);
      y += 8; doc.setFont("helvetica", "bold"); doc.text("PRODUCT NAME:", 14, y); doc.setFont("helvetica", "normal"); doc.text(String(sale.name || "").toUpperCase(), 50, y);
      y += 8; doc.setFont("helvetica", "bold"); doc.text("DATE:", 14, y); doc.setFont("helvetica", "normal"); doc.text(String(sale.date).slice(0, 10), 50, y);
      y += 8; doc.setFont("helvetica", "bold"); doc.text("TOTAL AMOUNT:", 14, y); doc.setFont("helvetica", "normal"); doc.text(`LKR ${amount.toFixed(2)}`, 50, y);

      if (creditRec) {
        y += 12; doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.text("CREDIT CUSTOMER", 14, y); y += 5; doc.line(14, y, 196, y); y += 8;
        doc.setFontSize(10); doc.setFont("helvetica", "normal");
        doc.text(`Customer: ${creditRec.customer_name || "-"}`, 14, y); y += 7;
        doc.text(`Contact: ${creditRec.contact_number || "-"}  |  Vehicle: ${creditRec.vehicle_number || "-"}`, 14, y); y += 7;
        doc.text(`Promise Date: ${String(creditRec.promise_date || "").slice(0, 10) || "-"}`, 14, y);
      }

      y += 15; doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.text("TRANSACTION BREAKDOWN", 14, y); y += 5; doc.line(14, y, 196, y); y += 10;
      doc.setFontSize(10); doc.setFont("helvetica", "normal");
      const rows: [string, string][] = [
        ["Unit Price (LKR)", `LKR ${num(sale.unit_price).toFixed(2)}`],
        ["Quantity", `${num(sale.quantity)}`],
        ["Amount (Unit x Qty)", `LKR ${amount.toFixed(2)}`],
        ["Discount - Manual (LKR)", `LKR ${discount.toFixed(2)}`],
        ["Paid (LKR)", `LKR ${paid.toFixed(2)}`],
        ["Credit (LKR)", `LKR ${credit.toFixed(2)}`],
        ["Net Balance (Amount - Discount - Paid - Credit)", `LKR ${balance.toFixed(2)}`],
      ];
      rows.forEach((row, i) => {
        const isLast = i === rows.length - 1;
        if (isLast) { doc.setFillColor(0, 0, 0); doc.rect(14, y - 6, 182, 10, "F"); doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); }
        else { doc.setTextColor(0, 0, 0); doc.setFont("helvetica", "normal"); if (i % 2 === 0) { doc.setFillColor(245, 245, 245); doc.rect(14, y - 6, 182, 10, "F"); } }
        doc.text(row[0], 16, y); doc.text(row[1], 196, y, { align: "right" }); y += 10;
      });
      y += 10; doc.setTextColor(0, 0, 0); doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.text("Calculation Note:", 14, y); y += 5; doc.setFont("helvetica", "normal"); doc.setFontSize(8);
      doc.text(`${num(sale.unit_price)} x ${num(sale.quantity)} = ${amount} | Net = ${amount} - ${discount} - ${paid} - ${credit} = ${balance}`, 14, y);
      y += 25; doc.line(14, y, 70, y); doc.line(130, y, 186, y); y += 5; doc.setFontSize(7); doc.text("Branch Manager Signature", 14, y); doc.text("System Seal", 130, y);
      y += 15; doc.setFontSize(7); doc.setTextColor(100, 100, 100); doc.text(`System Generated Document - Dearo Investment | ${new Date().toLocaleString()}`, 14, y);
      doc.save(`SALES-INCOME-${saleId}.pdf`);
    } catch (e) { console.error("PDF Error:", e); alert("PDF error: " + (e as any).message); }
    finally { setDownloading(false); }
  };

  if (loading) return <div className="min-h-screen bg-[#070a12] flex items-center justify-center"><Loader2 className="animate-spin text-red-500" /></div>;
  if (!sale) return <div className="min-h-screen bg-[#070a12] flex flex-col items-center justify-center text-slate-400 font-mono text-xs"><p>Record not found</p><Link href={`/dashboard/branches/${branchId}/add-expenses/sales_incomes`} className="text-red-400 mt-2 underline">Back</Link></div>;

  
  const amount = (() => { const up = num(sale.unit_price); const q = num(sale.quantity); return up > 0 && q > 0 ? up * q : num(sale.amount); })();
  const paid = num(sale.paid); 
  const dbDiscount = num(sale.discount);
  const autoDiscount = Math.max(0, amount - paid);
  const discount = dbDiscount === autoDiscount ? 0 : Math.max(0, dbDiscount); // 4287 ge 1000 -> 0, 4289 ge 125 -> 125
  const credit = creditRec ? num(creditRec.credit_amount) : num(sale.credit);
  const balance = Math.max(0, amount - discount - paid - credit);
  const totalReceived = paid + credit;
  const calc = { amount, paid, credit, discount, balance, billNo: String(sale.bill_number || sale.billNumber || "-") };

  const status = balance <= 0
    ? { label: "Fully Settled", cls: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30", Icon: CheckCircle2 }
    : credit > 0
      ? { label: "On Credit", cls: "bg-amber-500/15 text-amber-400 border-amber-500/30", Icon: Clock }
      : { label: "Balance Pending", cls: "bg-red-500/15 text-red-400 border-red-500/30", Icon: AlertTriangle };

  return (
    <div className="min-h-screen bg-[#070a12] p-6 sm:p-10 flex flex-col items-center font-mono text-xs text-slate-100">
      <style>{`@media print { .no-print { display: none !important; } body { background: white !important; } }`}</style>
      <div className="w-full max-w-4xl space-y-5">
        {/* Top Bar */}
        <div className="flex justify-between items-center border-b border-slate-800 pb-5 no-print">
          <Link href={`/dashboard/branches/${branchId}/add-expenses/sales_incomes`} className="flex items-center gap-2 px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-slate-400 hover:text-white"><ArrowLeft size={14} /> Back to Sales</Link>
          <div className="flex gap-2">
            <button onClick={handlePrint} className="w-10 h-10 bg-slate-900 border border-slate-700 rounded-xl flex items-center justify-center hover:bg-white hover:text-black" title="Print"><Printer size={14} /></button>
            <button onClick={handlePDF} disabled={downloading} className="h-10 px-5 bg-red-600 hover:bg-red-500 text-white rounded-xl flex items-center gap-2 font-black uppercase text-[10px] disabled:opacity-50">
              {downloading ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />} {downloading ? "Downloading..." : "Download PDF"}
            </button>
          </div>
        </div>

        {/* Receipt Card */}
        <div id="pdf-content" className="bg-white text-black rounded-2xl p-6 sm:p-8 shadow-2xl border border-slate-200 w-full">
          <div className="flex flex-col sm:flex-row justify-between gap-3 border-b-2 border-black pb-5 mb-5">
            <div>
              <h1 className="text-lg font-black uppercase tracking-widest flex items-center gap-2"><FileText size={18} /> Sales Income Receipt</h1>
              <p className="text-[10px] text-slate-500 mt-1 uppercase font-bold">Branch #{branchId} • ID: {sale.id} • Date: {String(sale.date).slice(0, 10)}</p>
            </div>
            <div className="text-left sm:text-right">
              <span className={`inline-flex items-center gap-1.5 text-[10px] font-black uppercase border px-3 py-1.5 rounded-full ${status.cls}`}><status.Icon size={12} /> {status.label}</span>
              <p className="text-[9px] mt-2 font-bold">REF: SALE/{String(sale.id).padStart(6, "0")}</p>
            </div>
          </div>

          {/* Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
            <div className="p-4 rounded-xl bg-slate-50 border"><p className="text-[9px] text-slate-500 uppercase font-bold flex items-center gap-1"><Hash size={10} /> Bill Number</p><p className="font-black mt-1 uppercase text-sm">{calc.billNo}</p></div>
            <div className="p-4 rounded-xl bg-slate-50 border"><p className="text-[9px] text-slate-500 uppercase font-bold flex items-center gap-1"><Tag size={10} /> Product</p><p className="font-black mt-1 uppercase text-sm">{sale.name}</p></div>
            <div className="p-4 rounded-xl bg-slate-50 border"><p className="text-[9px] text-slate-500 uppercase font-bold flex items-center gap-1"><Calendar size={10} /> Date</p><p className="font-black mt-1">{String(sale.date).slice(0, 10)}</p></div>
            <div className="p-4 rounded-xl bg-black text-white border"><p className="text-[9px] text-slate-400 uppercase font-bold">Net Balance</p><p className="font-black mt-1 text-base">{fmt(balance)}</p></div>
          </div>

          {/* Breakdown */}
          <div className="rounded-xl overflow-hidden border border-black mb-5">
            <div className="bg-slate-100 px-4 py-2.5 flex items-center gap-2 font-black uppercase text-[10px]"><Receipt size={12} /> Transaction Breakdown</div>
            <table className="w-full text-left">
              <tbody className="divide-y divide-slate-200">
                <tr><td className="p-4 text-slate-500 uppercase text-[10px] font-bold flex items-center gap-2"><DollarSign size={12} /> Unit Price</td><td className="p-4 text-right font-bold">{fmt(num(sale.unit_price))}</td></tr>
                <tr className="bg-slate-50"><td className="p-4 text-slate-500 uppercase text-[10px] font-bold">Quantity</td><td className="p-4 text-right font-bold">{num(sale.quantity)}</td></tr>
                <tr><td className="p-4 text-slate-500 uppercase text-[10px] font-bold">Amount (Unit × Qty)</td><td className="p-4 text-right font-black">{fmt(amount)}</td></tr>
                <tr className="bg-slate-50"><td className="p-4 text-slate-500 uppercase text-[10px] font-bold flex items-center gap-2"><BadgePercent size={12} /> Discount - Manual Only</td><td className="p-4 text-right font-black text-amber-600">{fmt(discount)}</td></tr>
                <tr><td className="p-4 text-slate-500 uppercase text-[10px] font-bold flex items-center gap-2"><Wallet size={12} /> Paid</td><td className="p-4 text-right font-black text-emerald-600">{fmt(paid)}</td></tr>
                <tr className="bg-slate-50"><td className="p-4 text-slate-500 uppercase text-[10px] font-bold flex items-center gap-2"><CreditCard size={12} /> Credit</td><td className="p-4 text-right font-black text-amber-600">{fmt(credit)}</td></tr>
                <tr><td className="p-4 text-slate-500 uppercase text-[10px] font-bold">Total Received (Paid + Credit)</td><td className="p-4 text-right font-black">{fmt(totalReceived)}</td></tr>
                <tr className="bg-black text-white"><td className="p-4 uppercase text-[10px] font-black">Net Balance (Amount - Discount - Paid - Credit)</td><td className="p-4 text-right font-black text-base">{fmt(balance)}</td></tr>
              </tbody>
            </table>
          </div>

          {/* Credit Customer */}
          {creditRec ? (
            <div className="rounded-xl border border-amber-500/40 bg-amber-50 p-4">
              <p className="font-black uppercase text-[10px] flex items-center gap-2"><CreditCard size={12} className="text-amber-600" /> Credit Customer Details</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3 text-[11px]">
                <p className="flex items-center gap-2"><User size={13} className="text-slate-500" /> <span className="text-slate-500 uppercase font-bold">Customer:</span> <b>{creditRec.customer_name || "-"}</b></p>
                <p className="flex items-center gap-2"><Phone size={13} className="text-slate-500" /> <span className="text-slate-500 uppercase font-bold">Contact:</span> <b>{creditRec.contact_number || "-"}</b></p>
                <p className="flex items-center gap-2"><Car size={13} className="text-slate-500" /> <span className="text-slate-500 uppercase font-bold">Vehicle:</span> <b>{creditRec.vehicle_number || "-"}</b></p>
                <p className="flex items-center gap-2"><Calendar size={13} className="text-slate-500" /> <span className="text-slate-500 uppercase font-bold">Promise Date:</span> <b>{String(creditRec.promise_date || "").slice(0, 10) || "-"}</b></p>
              </div>
              <p className="text-[10px] text-slate-500 mt-3">Calculation: {fmt(amount)} - {fmt(discount)} - {fmt(paid)} - {fmt(credit)} = {fmt(balance)}</p>
            </div>
          ) : (
            <p className="text-[10px] text-slate-500">Calculation: {fmt(amount)} - {fmt(discount)} - {fmt(paid)} - {fmt(credit)} = {fmt(balance)} • No credit record for this bill.</p>
          )}

          <div className="flex justify-between mt-8 pt-4 border-t border-dashed border-slate-300 text-[9px] text-slate-500">
            <p>Branch Manager Signature</p>
            <p>System Generated • Dearo Investment • {new Date().toLocaleString()}</p>
          </div>
        </div>
      </div>
    </div>
  );
}