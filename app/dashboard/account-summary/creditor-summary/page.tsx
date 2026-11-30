"use client";
import React, { useEffect, useMemo, useState, useCallback } from "react";
import { Calendar, CreditCard, Building2, Loader2, Search, Download, Phone, Car, User, ArrowLeft, Filter } from "lucide-react";
import Link from "next/link";

const fmt = (n: number) => `LKR ${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
const numeric = (v: any) => Number(v ?? 0) || 0;

const parseData = (result: any): any[] => {
  if (Array.isArray(result)) return result;
  if (Array.isArray(result?.data)) return result.data;
  if (Array.isArray(result?.rows)) return result.rows;
  return [];
};

const fetchOne = async (url: string): Promise<any[]> => {
  try {
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) return [];
    const j = await r.json().catch(() => null);
    return parseData(j);
  } catch { return []; }
};

const getRecordBranchId = (r: any) => String(r.branchId ?? r.branch_id ?? r.branch ?? r.branchID ?? "");

export default function CreditorSummaryPage() {
  const [date, setDate] = useState("all");
  const [branchFilter, setBranchFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all"); // all | has-bill | no-bill
  const [isLoading, setIsLoading] = useState(true);
  const [credits, setCredits] = useState<any[]>([]);
  const [incomes, setIncomes] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [allDates, setAllDates] = useState<string[]>([]);

  const fetchAll = useCallback(async () => {
    setIsLoading(true);
    try {
      const bData = await fetchOne(`/api/branch`);
      let branchList: any[] = bData.map((b: any) => ({ id: String(b.id ?? b.branch_id), branch_name: b.branchName || b.bName || b.branch_name || b.name || `Branch ${b.id}` }));
      branchList = Array.from(new Map(branchList.map((b: any) => [String(b.id), b])).values());
      setBranches(branchList);
      const ids = branchList.map((b: any) => String(b.id)).filter(Boolean);
      const getName = (id: any) => branchList.find((x: any) => String(x.id) === String(id))?.branch_name || `Branch ${id}`;

      // Credits - okkoma branch walin
      const creditChunks = await Promise.all(ids.map(async (id) => {
        const rows = await fetchOne(`/api/expences/sales-credits?branch_id=${encodeURIComponent(id)}`);
        return rows.map((r: any) => ({ ...r, _branchId: getRecordBranchId(r) || String(id), _branchName: getName(getRecordBranchId(r) || String(id)) }));
      }));
      const seenC = new Set<string>();
      const allCredits: any[] = [];
      creditChunks.flat().forEach((r: any) => {
        const k = r.id != null && r.id !== "" ? `id:${String(r.id)}` : `nob:${r._branchId}|${r.bill_number}|${r.credit_amount}|${r.customer_name}`;
        if (seenC.has(k)) return; seenC.add(k); allCredits.push(r);
      });
      setCredits(allCredits);

      // Incomes - Bill ekata match karanna
      const incomeChunks = await Promise.all(ids.map(async (id) => {
        const rows = await fetchOne(`/api/expences/sales-incomes?branch_id=${encodeURIComponent(id)}`);
        return rows.map((r: any) => ({ ...r, _branchId: getRecordBranchId(r) || String(id), _branchName: getName(getRecordBranchId(r) || String(id)) }));
      }));
      const seenI = new Set<string>();
      const allIncomes: any[] = [];
      incomeChunks.flat().forEach((r: any) => {
        const k = r.id != null && r.id !== "" ? `id:${String(r.id)}` : `nob:${r._branchId}|${r.bill_number}|${r.amount}|${r.date}`;
        if (seenI.has(k)) return; seenI.add(k); allIncomes.push(r);
      });
      setIncomes(allIncomes);

      const dates = Array.from(new Set(allCredits.map((r: any) => String(r.created_date || r.date || r.created_at || "").slice(0, 10)).filter(Boolean))).sort().reverse().slice(0, 30);
      setAllDates(dates);
    } finally { setIsLoading(false); }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const getBranchName = (r: any) => r._branchName || "-";
  const getCreditDate = (r: any) => String(r.created_date || r.date || r.created_at || "").slice(0, 10);

  // Bill eka hoyala - Amount / Paid / Item name ganna
  const getIncomeByBill = (c: any) => {
    const bill = String(c.bill_number || "").trim().toLowerCase();
    if (!bill || bill === "-") return undefined;
    return incomes.find((i: any) => {
      if (String(i.bill_number || i.billNumber || "").trim().toLowerCase() !== bill) return false;
      const cBranch = String(c._branchId || "");
      const iBranch = String(i._branchId || getRecordBranchId(i) || "");
      if (cBranch && iBranch && cBranch !== iBranch) return false;
      return true;
    });
  };

  const filtered = useMemo(() => {
    return credits.filter((c: any) => {
      if (date !== "all" && getCreditDate(c) !== date) return false;
      if (branchFilter !== "all" && String(c._branchId) !== branchFilter) return false;
      if (numeric(c.credit_amount) <= 0) return false;
      if (statusFilter === "has-bill" && !getIncomeByBill(c)) return false;
      if (statusFilter === "no-bill" && getIncomeByBill(c)) return false;
      if (search) {
        const s = search.toLowerCase();
        const income = getIncomeByBill(c);
        const hay = `${c.customer_name} ${c.bill_number} ${c.vehicle_number} ${c.contact_number} ${c.product_name} ${getBranchName(c)} ${income?.name || ""}`.toLowerCase();
        if (!hay.includes(s)) return false;
      }
      return true;
    }).sort((a, b) => numeric(b.credit_amount) - numeric(a.credit_amount));
  }, [credits, incomes, date, branchFilter, statusFilter, search]);

  const totalCredit = useMemo(() => filtered.reduce((t, r) => t + numeric(r.credit_amount), 0), [filtered]);
  const totalCustomers = useMemo(() => new Set(filtered.map((r: any) => String(r.customer_name || "").toLowerCase().trim())).size, [filtered]);
  const totalPaidForFiltered = useMemo(() => filtered.reduce((t, r: any) => t + numeric(getIncomeByBill(r)?.paid || 0), 0), [filtered]);
  const totalAmountForFiltered = useMemo(() => filtered.reduce((t, r: any) => {
    const inc: any = getIncomeByBill(r);
    if (!inc) return t + numeric(r.credit_amount);
    const up = numeric(inc.unit_price ?? inc.unitPrice);
    const qty = numeric(inc.quantity);
    const amt = up > 0 && qty > 0 ? up * qty : numeric(inc.amount);
    return t + amt;
  }, 0), [filtered]);

  // Customer la group karala - ekkenekge total credit eka balanna
  const byCustomer = useMemo(() => {
    const map = new Map<string, any>();
    filtered.forEach((c: any) => {
      const key = String(c.customer_name || "Unknown").trim().toLowerCase();
      if (!map.has(key)) map.set(key, { name: c.customer_name || "Unknown", contact: c.contact_number, vehicle: c.vehicle_number, count: 0, total: 0, bills: [] });
      const row = map.get(key);
      row.count += 1;
      row.total += numeric(c.credit_amount);
      row.bills.push(c.bill_number);
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [filtered]);

  const exportCSV = () => {
    const head = "Customer,Contact,Vehicle,Branch,Bill No,Product,Date,Promise Date,Credit Amount,Paid,Total Amount";
    const body = filtered.map((c: any) => {
      const inc: any = getIncomeByBill(c);
      const up = numeric(inc?.unit_price ?? inc?.unitPrice);
      const qty = numeric(inc?.quantity);
      const amt = inc ? (up > 0 && qty > 0 ? up * qty : numeric(inc.amount)) : numeric(c.credit_amount);
      return [`"${c.customer_name || ""}"`, `"${c.contact_number || ""}"`, `"${c.vehicle_number || ""}"`, `"${getBranchName(c)}"`, `"${c.bill_number || ""}"`, `"${c.product_name || inc?.name || ""}"`, getCreditDate(c), String(c.promise_date || "").slice(0, 10), numeric(c.credit_amount), numeric(inc?.paid || 0), amt].join(",");
    }).join("\n");
    const blob = new Blob([head + "\n" + body], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `creditor-summary-${date}.csv`; a.click();
  };

  return (
    <div className="min-h-screen bg-[#060913] p-6 sm:p-10 font-sans text-xs text-slate-100">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-white/[0.06] pb-6">
          <div>
            <Link href="/dashboard/account-summary/day-summary" className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white mb-2"><ArrowLeft size={12} /> Day Summary ekata yanna</Link>
            <h1 className="flex items-center gap-2 text-xl sm:text-2xl font-black tracking-wider uppercase">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30"><CreditCard size={18} /></span>
              Creditor Summary
            </h1>
            <p className="mt-1 text-slate-400">Sales Incomes yata thiyena Creditors la okkoma - Nayata ganna thiyena mudal</p>
          </div>
          <div className="flex gap-2">
            <button onClick={fetchAll} className="rounded-xl bg-amber-500 px-4 py-2.5 font-bold text-black hover:bg-amber-400">Refresh</button>
            <button onClick={exportCSV} className="flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 font-bold text-black hover:bg-slate-200"><Download size={14} /> Export CSV</button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/[0.06] bg-[#0B1226] p-4">
          <div className="flex items-center gap-2"><Calendar size={14} className="text-slate-400" />
            <select value={date} onChange={e => setDate(e.target.value)} className="rounded-xl bg-slate-950 px-3 py-2.5 text-slate-200 ring-1 ring-white/10 focus:outline-none">
              <option value="all">All Dates</option>
              {allDates.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
            <input type="date" value={date === "all" ? "" : date} onChange={e => setDate(e.target.value || "all")} className="rounded-xl bg-slate-950 px-3 py-2.5 text-slate-200 ring-1 ring-white/10 focus:outline-none" />
          </div>
          <div className="flex items-center gap-2"><Building2 size={14} className="text-slate-400" />
            <select value={branchFilter} onChange={e => setBranchFilter(e.target.value)} className="rounded-xl bg-slate-950 px-3 py-2.5 text-slate-200 ring-1 ring-white/10 focus:outline-none">
              <option value="all">All Branches</option>
              {branches.map((b: any) => <option key={b.id} value={String(b.id)}>{b.branch_name}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-2"><Filter size={14} className="text-slate-400" />
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="rounded-xl bg-slate-950 px-3 py-2.5 text-slate-200 ring-1 ring-white/10 focus:outline-none">
              <option value="all">Okkoma Creditors</option>
              <option value="has-bill">Bill Thiyena Ewa witharak</option>
              <option value="no-bill">Bill Nathi Ewa witharak</option>
            </select>
          </div>
          <div className="relative flex-1 min-w-[220px]"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search customer / bill / vehicle / phone / product..." className="w-full rounded-xl bg-slate-950 py-2.5 pl-8 pr-3 ring-1 ring-white/10 focus:outline-none focus:ring-amber-500/50" /></div>
        </div>

        {isLoading ? <div className="flex justify-center py-16 text-slate-400"><Loader2 className="animate-spin" /> Loading...</div> : (
          <>
            {/* Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.05] p-5">
                <p className="text-[10px] font-bold tracking-widest text-slate-400 uppercase">Total Credit - Nayata Ganna</p>
                <p className="mt-3 text-2xl font-black text-amber-400">{fmt(totalCredit)}</p>
                <p className="mt-1 text-[10px] text-slate-500">{filtered.length} credit records</p>
              </div>
              <div className="rounded-2xl border border-white/[0.06] bg-[#0B1226] p-5">
                <p className="text-[10px] font-bold tracking-widest text-slate-500 uppercase">Total Customers</p>
                <p className="mt-3 text-2xl font-black text-white">{totalCustomers}</p>
                <p className="mt-1 text-[10px] text-slate-500">Wen wenama customers la</p>
              </div>
              <div className="rounded-2xl border border-white/[0.06] bg-[#0B1226] p-5">
                <p className="text-[10px] font-bold tracking-widest text-slate-500 uppercase">Total Amount (Bill)</p>
                <p className="mt-3 text-2xl font-black text-red-400">{fmt(totalAmountForFiltered)}</p>
                <p className="mt-1 text-[10px] text-slate-500">Credit karapu bill wala total amount</p>
              </div>
              <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.05] p-5">
                <p className="text-[10px] font-bold tracking-widest text-slate-400 uppercase">Total Paid (E Bill Wala)</p>
                <p className="mt-3 text-2xl font-black text-emerald-400">{fmt(totalPaidForFiltered)}</p>
                <p className="mt-1 text-[10px] text-slate-500">Discount = Amount - Paid</p>
              </div>
            </div>

            {/* Customer wise summary */}
            <div className="rounded-2xl border border-white/[0.06] bg-[#0B1226] p-5">
              <h3 className="font-bold uppercase tracking-wider flex items-center gap-2"><User size={14} className="text-amber-400" /> Customer Wise - Kauda Kiiyak Diya Yuthu Da</h3>
              {byCustomer.length === 0 ? <p className="py-6 text-center text-slate-500">Creditors la na.</p> : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-4">
                  {byCustomer.slice(0, 12).map((c: any, i: number) => (
                    <div key={i} className="rounded-xl border border-white/[0.06] bg-slate-950/40 p-4 flex items-center justify-between">
                      <div>
                        <p className="font-bold flex items-center gap-2"><span className="w-7 h-7 rounded-full bg-amber-500/15 text-amber-400 flex items-center justify-center font-black">{String(c.name || "?").charAt(0).toUpperCase()}</span>{c.name}</p>
                        <p className="text-[10px] text-slate-400 mt-1 flex items-center gap-1"><Phone size={10} /> {c.contact || "-"} • <Car size={10} /> {c.vehicle || "-"}</p>
                        <p className="text-[10px] text-slate-500 mt-1">{c.count} bills • {c.bills.join(", ")}</p>
                      </div>
                      <p className="font-black text-amber-400 text-base">{fmt(c.total)}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Full Table */}
            <div className="rounded-2xl border border-amber-500/20 bg-[#0B1226] p-5">
              <h3 className="font-bold uppercase tracking-wider">All Creditors • {filtered.length} Records</h3>
              {filtered.length === 0 ? <p className="py-8 text-center text-slate-500">Creditors la na.</p> : (
                <div className="overflow-x-auto mt-4">
                  <table className="w-full text-left min-w-[1100px]">
                    <thead><tr className="border-b border-white/[0.06] text-[10px] uppercase text-slate-500"><th className="py-3">Creditor</th><th className="py-3">Branch</th><th className="py-3">Bill No</th><th className="py-3">Product / Item</th><th className="py-3">Date</th><th className="py-3">Promise Date</th><th className="py-3 text-right">Amount</th><th className="py-3 text-right">Paid</th><th className="py-3 text-right">Discount</th><th className="py-3 text-right">Credit</th></tr></thead>
                    <tbody>
                      {filtered.map((c: any) => {
                        const inc: any = getIncomeByBill(c);
                        const up = numeric(inc?.unit_price ?? inc?.unitPrice);
                        const qty = numeric(inc?.quantity);
                        const amt = inc ? (up > 0 && qty > 0 ? up * qty : numeric(inc.amount)) : numeric(c.credit_amount);
                        const paid = numeric(inc?.paid || 0);
                        const discount = Math.max(0, amt - paid);
                        return (
                          <tr key={c.id} className="border-b border-white/[0.04]">
                            <td className="py-3"><p className="font-bold flex items-center gap-2"><span className="w-7 h-7 rounded-full bg-amber-500/15 text-amber-400 flex items-center justify-center font-black">{String(c.customer_name || "?").charAt(0).toUpperCase()}</span>{c.customer_name}</p><p className="text-[10px] text-slate-400 flex items-center gap-1 mt-1"><Phone size={10} /> {c.contact_number || "-"} • <Car size={10} /> {c.vehicle_number || "-"}</p></td>
                            <td className="py-3 font-bold">{getBranchName(c)}</td>
                            <td className="py-3 font-bold">{c.bill_number || "-"}</td>
                            <td className="py-3">{c.product_name || inc?.name || "-"}</td>
                            <td className="py-3 text-slate-400">{getCreditDate(c)}</td>
                            <td className="py-3">{String(c.promise_date || "").slice(0, 10) || "-"}</td>
                            <td className="py-3 text-right font-black text-red-400">LKR {amt.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                            <td className="py-3 text-right font-black text-emerald-400">LKR {paid.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                            <td className="py-3 text-right font-black text-amber-400">LKR {discount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                            <td className="py-3 text-right font-black text-amber-400">LKR {numeric(c.credit_amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot><tr className="font-black"><td colSpan={6} className="py-3 text-right">Total ({filtered.length})</td><td className="py-3 text-right text-red-400">{fmt(totalAmountForFiltered)}</td><td className="py-3 text-right text-emerald-400">{fmt(totalPaidForFiltered)}</td><td className="py-3 text-right text-amber-400">{fmt(totalAmountForFiltered - totalPaidForFiltered > 0 ? totalAmountForFiltered - totalPaidForFiltered : 0)}</td><td className="py-3 text-right text-amber-400">{fmt(totalCredit)}</td></tr></tfoot>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}