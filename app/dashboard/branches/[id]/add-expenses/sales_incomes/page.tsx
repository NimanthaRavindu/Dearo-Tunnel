"use client";
import React, { useEffect, useMemo, useState, useCallback } from "react";
import Link from "next/link";
import { Calendar, CreditCard, Building2, Loader2, Search, Download, Phone, Car, ArrowLeft, Filter, Wallet, Users, AlertTriangle, TrendingUp, ChevronRight } from "lucide-react";

const fmt = (n: number) => `LKR ${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
const numeric = (v: any) => Number(v ?? 0) || 0;

const parseAny = (r: any): any[] => {
  if (!r) return [];
  if (Array.isArray(r)) return r;
  if (Array.isArray(r?.data)) return r.data;
  if (Array.isArray(r?.rows)) return r.rows;
  if (Array.isArray(r?.branches)) return r.branches;
  return [];
};

// ✅ HARI ENDPOINT - Sales Income page eke thiyena eka ma
const fetchCreditsByBranch = async (branchId: string): Promise<any[]> => {
  try {
    const res = await fetch(`/api/expences/sales-credits?branch_id=${encodeURIComponent(branchId)}`, { cache: "no-store" });
    const j = await res.json().catch(() => null);
    console.log("CREDITS:", branchId, j);
    if (!res.ok) return [];
    return parseAny(j);
  } catch { return []; }
};
// ✅ Sales Incomes - Product / Total eka hariyata ganna (Unit x Qty)
const fetchIncomesByBranch = async (branchId: string): Promise<any[]> => {
  try {
    const res = await fetch(`/api/expences/sales-incomes?branch_id=${encodeURIComponent(branchId)}`, { cache: "no-store" });
    const j = await res.json().catch(() => null);
    if (!res.ok) return [];
    return parseAny(j);
  } catch { return []; }
};
const fetchBranches = async (): Promise<any[]> => {
  const urls = [`/api/branch`, `/api/branches`];
  for (const u of urls) {
    try {
      const res = await fetch(u, { cache: "no-store" });
      if (!res.ok) continue;
      const j = await res.json().catch(() => null);
      const arr = parseAny(j);
      if (arr.length > 0) return arr;
    } catch {}
  }
  return [];
};

export default function CreditorSummaryPage() {
  const [date, setDate] = useState("all");
  const [branchFilter, setBranchFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [isLoading, setIsLoading] = useState(true);
  const [credits, setCredits] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [allDates, setAllDates] = useState<string[]>([]);
  const [debug, setDebug] = useState("");

  const fetchAll = useCallback(async () => {
    setIsLoading(true);
    setDebug("");
    try {
      const bData = await fetchBranches();
      let branchList: any[] = bData.map((b: any) => ({
        id: String(b.id ?? b.branch_id ?? b.branchId ?? b.code ?? ""),
        branch_name: b.branchName || b.bName || b.branch_name || b.name || b.branch || `Branch ${b.id ?? b.branch_id}`,
      })).filter((b: any) => b.id && b.id !== "undefined" && b.id !== "null");
      branchList = Array.from(new Map(branchList.map((b: any) => [String(b.id), b])).values());

      const getName = (id: any) => branchList.find((x: any) => String(x.id) === String(id))?.branch_name || `Branch ${id}`;

      // ✅ Branch ids - /api/branch eken ena ewa + 1-20 okkoma (Sales Income page eke branchId eka params eken ena nisa)
      const tryIds = Array.from(new Set([...branchList.map((b: any) => String(b.id)), "1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20"]));

      const all: any[] = [];
      const seen = new Set<string>();
      // Okkoma branch walin credits + incomes ekata gannawa
      const chunks = await Promise.all(tryIds.map(async (id) => {
        const [cRows, iRows] = await Promise.all([fetchCreditsByBranch(id), fetchIncomesByBranch(id)]);
        return { id, cRows, iRows };
      }));

      const incomeByBill = new Map<string, any>();
      chunks.forEach(({ id, iRows }) => {
        iRows.forEach((inc: any) => {
          const bill = String(inc.bill_number || inc.billNumber || "").trim().toLowerCase();
          if (!bill || bill === "-") return;
          const up = numeric(inc.unit_price); const qty = numeric(inc.quantity);
          const total = up > 0 && qty > 0 ? up * qty : numeric(inc.amount);
          incomeByBill.set(`${id}|${bill}|${String(inc.date || "").slice(0, 10)}`, { ...inc, _totalCalc: total });
          if (!incomeByBill.has(`${id}|${bill}`)) incomeByBill.set(`${id}|${bill}`, { ...inc, _totalCalc: total });
        });
      });

      chunks.forEach(({ id, cRows }) => {
        cRows.forEach((r: any) => {
          const k = r.id ? `id:${String(r.id)}` : `nob:${id}|${r.bill_number}|${r.credit_amount}|${r.customer_name}`;
          if (seen.has(k)) return; seen.add(k);
          const bill = String(r.bill_number || "").trim().toLowerCase();
          const inc = incomeByBill.get(`${id}|${bill}|${String(r.created_date || "").slice(0, 10)}`) || incomeByBill.get(`${id}|${bill}`);
          const totalFromIncome = inc ? numeric(inc._totalCalc) : 0;
          all.push({
            ...r,
            _branchId: String(r.branch_id ?? r.branchId ?? id),
            _branchName: getName(String(r.branch_id ?? r.branchId ?? id)),
            _credit: numeric(r.credit_amount),
            // ✅ Total = Sales Income eke Unit x Qty, nathnam sales_credits eke total_amount
            _total: totalFromIncome > 0 ? totalFromIncome : (numeric(r.total_amount) > 0 ? numeric(r.total_amount) : numeric(r.credit_amount)),
            _paid: numeric(r.paid_amount),
            _product: r.product_name || inc?.name || "-",
            _date: String(r.created_date || r.date || r.created_at || "").slice(0, 10),
            _promise: String(r.promise_date || "").slice(0, 10),
          });
        });
      });

      setCredits(all);
      // Branch list eka hoyagatta ids walin update karanawa
      const foundIds = Array.from(new Set(all.map((r: any) => String(r._branchId))));
      const finalBranches = foundIds.map(fid => branchList.find((b: any) => String(b.id) === fid) || { id: fid, branch_name: `Branch ${fid}` });
      setBranches(finalBranches.length > 0 ? finalBranches : branchList);
      if (all.length === 0) setDebug("Thawa data awe naa - F12 > Console eke CREDITS kiyala thiyena eka screenshot ekak ewanna.");
      setAllDates(Array.from(new Set(all.map((r: any) => r._date).filter(Boolean))).sort().reverse().slice(0, 30));
    } finally { setIsLoading(false); }
  }, []);
  useEffect(() => { fetchAll(); }, [fetchAll]);

  const isOverdue = (c: any) => c._promise ? new Date(c._promise) < new Date(new Date().toISOString().slice(0, 10)) : false;

  const filtered = useMemo(() => credits.filter((c: any) => {
    if (date !== "all" && c._date !== date) return false;
    if (branchFilter !== "all" && String(c._branchId) !== branchFilter) return false;
    if (c._credit <= 0) return false;
    if (statusFilter === "overdue" && !isOverdue(c)) return false;
    if (statusFilter === "today" && c._promise !== new Date().toISOString().slice(0, 10)) return false;
    if (search) {
      const s = search.toLowerCase();
      const hay = `${c.customer_name} ${c.bill_number} ${c.vehicle_number} ${c.contact_number} ${c._product} ${c._branchName}`.toLowerCase();
      if (!hay.includes(s)) return false;
    }
    return true;
  }).sort((a, b) => b._credit - a._credit), [credits, date, branchFilter, statusFilter, search]);

  const totalCredit = useMemo(() => filtered.reduce((t, r) => t + r._credit, 0), [filtered]);
  const totalAmount = useMemo(() => filtered.reduce((t, r) => t + r._total, 0), [filtered]);
  const totalPaid = useMemo(() => filtered.reduce((t, r) => t + r._paid, 0), [filtered]);
  const totalCustomers = useMemo(() => new Set(filtered.map((r: any) => String(r.customer_name || "").toLowerCase().trim())).size, [filtered]);
  const overdueTotal = useMemo(() => filtered.filter(isOverdue).reduce((t, r) => t + r._credit, 0), [filtered]);
  const overdueCount = useMemo(() => filtered.filter(isOverdue).length, [filtered]);

  const exportCSV = () => {
    const head = "Creditor (Customer),Contact,Vehicle,Branch,Bill No,Product,Promise Date,Credit Amount,Paid Amount,Total Amount";
    const body = filtered.map((c: any) => [`"${c.customer_name || ""}"`, `"${c.contact_number || ""}"`, `"${c.vehicle_number || ""}"`, `"${c._branchName}"`, `"${c.bill_number || ""}"`, `"${c._product || ""}"`, c._promise, c._credit, c._paid, c._total].join(",")).join("\n");
    const blob = new Blob([head + "\n" + body], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `creditor-summary-${date}.csv`; a.click();
  };

  return (
    <div className="min-h-screen bg-[#060913] p-4 sm:p-6 lg:p-8 font-sans text-xs text-slate-100">
      <div className="mx-auto max-w-[1280px] space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-white/[0.06] pb-6">
          <div>
            <Link href="/dashboard/account-summary/day-summary" className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white"><ArrowLeft size={12} /> Back to Day Summary</Link>
            <h1 className="mt-1 flex items-center gap-2 text-xl sm:text-2xl font-black tracking-wider uppercase">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30"><CreditCard size={18} /></span>
              Creditor Summary
            </h1>
            <p className="mt-1 text-slate-400">Credit karapu okkoma customer la - Nayata ganna thiyena mudal</p>
            <div className="mt-2 flex items-center gap-1 text-[11px] text-slate-500"><span>Account Summary</span><ChevronRight size={12} /><span className="text-amber-400 font-bold">Creditor Summary</span></div>
          </div>
          <div className="flex gap-2 shrink-0">
            <button onClick={fetchAll} className="rounded-xl bg-amber-500 px-4 py-2.5 font-bold text-black hover:bg-amber-400">Refresh</button>
            <button onClick={exportCSV} className="flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 font-bold text-black hover:bg-slate-200"><Download size={14} /> Export CSV</button>
          </div>
        </div>

        {debug && <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-[12px] text-red-300">{debug}</div>}

        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/[0.06] bg-[#0B1226] p-4">
          <div className="flex items-center gap-2"><Calendar size={14} className="text-slate-400" />
            <select value={date} onChange={e => setDate(e.target.value)} className="rounded-xl bg-slate-950 px-3 py-2.5 text-slate-200 ring-1 ring-white/10 focus:outline-none"><option value="all">All Dates</option>{allDates.map(d => <option key={d} value={d}>{d}</option>)}</select>
            <input type="date" value={date === "all" ? "" : date} onChange={e => setDate(e.target.value || "all")} className="rounded-xl bg-slate-950 px-3 py-2.5 text-slate-200 ring-1 ring-white/10 focus:outline-none" />
          </div>
          <div className="flex items-center gap-2"><Building2 size={14} className="text-slate-400" />
            <select value={branchFilter} onChange={e => setBranchFilter(e.target.value)} className="rounded-xl bg-slate-950 px-3 py-2.5 text-slate-200 ring-1 ring-white/10 focus:outline-none"><option value="all">All Branches ({branches.length})</option>{branches.map((b: any) => <option key={b.id} value={String(b.id)}>{b.branch_name}</option>)}</select>
          </div>
          <div className="flex items-center gap-2"><Filter size={14} className="text-slate-400" />
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="rounded-xl bg-slate-950 px-3 py-2.5 text-slate-200 ring-1 ring-white/10 focus:outline-none">
              <option value="all">Okkoma Creditors</option><option value="overdue">Overdue Only</option><option value="today">Promise Today</option>
            </select>
          </div>
          <div className="relative flex-1 min-w-[220px]"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search creditor / bill / vehicle / phone..." className="w-full rounded-xl bg-slate-950 py-2.5 pl-8 pr-3 ring-1 ring-white/10 focus:outline-none focus:ring-amber-500/50" /></div>
        </div>

        {isLoading ? <div className="flex justify-center py-16 text-slate-400"><Loader2 className="animate-spin" /> Loading...</div> : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.05] p-5">
                <p className="text-[10px] font-bold tracking-widest text-slate-400 uppercase flex items-center gap-2"><Wallet size={13} /> Total Credit • {date === "all" ? "All Dates" : date}</p>
                <p className="mt-3 text-2xl font-black text-amber-400">{fmt(totalCredit)}</p>
                <p className="mt-1 text-[10px] text-slate-500">{filtered.length} records • Nayata ganna mudal</p>
              </div>
              <div className="rounded-2xl border border-white/[0.06] bg-[#0B1226] p-5">
                <p className="text-[10px] font-bold tracking-widest text-slate-500 uppercase flex items-center gap-2"><Users size={13} /> Total Customers</p>
                <p className="mt-3 text-2xl font-black text-white">{totalCustomers}</p>
                <p className="mt-1 text-[10px] text-slate-500">Wen wenama customers la</p>
              </div>
              <div className="rounded-2xl border border-red-500/20 bg-red-500/[0.05] p-5">
                <p className="text-[10px] font-bold tracking-widest text-slate-400 uppercase flex items-center gap-2"><AlertTriangle size={13} /> Overdue • Promise Date Pannala</p>
                <p className="mt-3 text-2xl font-black text-red-400">{fmt(overdueTotal)}</p>
                <p className="mt-1 text-[10px] text-slate-500">{overdueCount} bills overdue</p>
              </div>
              <div className="rounded-2xl border border-white/[0.06] bg-[#0B1226] p-5">
                <p className="text-[10px] font-bold tracking-widest text-slate-500 uppercase flex items-center gap-2"><TrendingUp size={13} /> Total Bill Amount</p>
                <p className="mt-3 text-2xl font-black text-white">{fmt(totalAmount)}</p>
                <p className="mt-1 text-[10px] text-slate-500">Paid {fmt(totalPaid)} • Credit {fmt(totalCredit)}</p>
              </div>
            </div>

            <div className="rounded-2xl border border-amber-500/20 bg-[#0B1226] p-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="flex items-center gap-2 font-bold uppercase tracking-wider"><CreditCard size={14} className="text-amber-400" /> Creditors • {date === "all" ? "All Dates" : date} • {filtered.length} Customers</h3>
                  <p className="text-[10px] text-slate-500 mt-1">Credit karapu okkoma customer la - Total {fmt(totalCredit)}</p>
                </div>
              </div>

              {filtered.length === 0 ? <p className="py-8 text-center text-slate-500">Creditors la na.</p> : (
                <div className="overflow-x-auto mt-4">
                  <table className="w-full text-left min-w-[720px]">
                    <thead><tr className="border-b border-white/[0.06] text-[10px] uppercase text-slate-500"><th className="py-3">Creditor (Customer)</th><th className="py-3">Branch</th><th className="py-3">Bill No</th><th className="py-3">Product</th><th className="py-3">Promise Date</th><th className="py-3">Credit Amount</th><th className="py-3 text-right">Total</th></tr></thead>
                    <tbody>
                      {filtered.map((r: any) => {
                        const overdue = isOverdue(r);
                        return (
                          <tr key={r.id} className="border-b border-white/[0.04]">
                            <td className="py-3">
                              <p className="font-bold flex items-center gap-2"><span className="w-7 h-7 rounded-full bg-amber-500/15 text-amber-400 flex items-center justify-center font-black">{String(r.customer_name || "?").charAt(0).toUpperCase()}</span>{r.customer_name}</p>
                              <p className="text-[10px] text-slate-400 flex items-center gap-1 mt-1"><Phone size={10} /> {r.contact_number || "-"} • <Car size={10} /> {r.vehicle_number || "-"}</p>
                              {overdue && <span className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/15 text-red-400 text-[9px] font-bold"><AlertTriangle size={9} /> Overdue</span>}
                            </td>
                            <td className="py-3 font-bold">{r._branchName}</td>
                            <td className="py-3 font-bold">{r.bill_number || "-"}</td>
                            <td className="py-3">{r._product || "-"}</td>
                            <td className="py-3">{r._promise || "-"}</td>
                            <td className="py-3 text-right font-black text-amber-400">{fmt(r._credit)}</td>
                            <td className="py-3 text-right">{fmt(r._total)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot><tr className="font-black"><td colSpan={5} className="py-3 text-right">Total Credit ({filtered.length})</td><td className="py-3 text-right text-amber-400">{fmt(totalCredit)}</td><td className="py-3 text-right">{fmt(totalAmount)}</td></tr></tfoot>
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