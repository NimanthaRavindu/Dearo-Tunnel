"use client";
import React, { useEffect, useMemo, useState, useCallback } from "react";
import Link from "next/link";
import { Calendar, CreditCard, Building2, Loader2, Search, Download, Phone, Car, ArrowLeft, Filter, Wallet, Users, AlertTriangle, TrendingUp, ChevronRight, CheckSquare, Square, X } from "lucide-react";

const fmt = (n: number) => `LKR ${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
const numeric = (v: any) => Number(v ?? 0) || 0;
const getToday = () => new Date().toISOString().split("T")[0];

const parseAny = (r: any): any[] => {
  if (!r) return [];
  if (Array.isArray(r)) return r;
  if (Array.isArray(r?.data)) return r.data;
  if (Array.isArray(r?.rows)) return r.rows;
  if (Array.isArray(r?.branches)) return r.branches;
  return [];
};

const fetchCreditsByBranch = async (branchId: string): Promise<any[]> => {
  try {
    const res = await fetch(`/api/expences/sales-credits?branch_id=${encodeURIComponent(branchId)}`, { cache: "no-store" });
    const j = await res.json().catch(() => null);
    if (!res.ok) return [];
    return parseAny(j);
  } catch { return []; }
};
const fetchBranches = async (): Promise<any[]> => {
  for (const u of [`/api/branches`]) {
    try {
      const res = await fetch(u, { cache: "no-store" });
      if (!res.ok) continue;
      const arr = parseAny(await res.json().catch(() => null));
      if (arr.length > 0) return arr;
    } catch {}
  }
  return [];
};

const getCreditStatus = (promiseDate: string) => {
  const d = (promiseDate || "").slice(0, 10);
  const today = getToday();
  if (d < today) return { label: "Overdue", cls: "bg-red-500/15 text-red-400 border-red-500/30" };
  if (d === today) return { label: "Due Today", cls: "bg-amber-500/15 text-amber-400 border-amber-500/30" };
  return { label: "Pending", cls: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" };
};

function DateInput({ value, onChange, className = "", iconSize = 14 }: { value: string; onChange: (e: React.ChangeEvent<HTMLInputElement>) => void; className?: string; iconSize?: number; }) {
  return (
    <div className="relative">
      <input
        type="date" value={value} onChange={onChange}
        onClick={(e) => { try { (e.currentTarget as HTMLInputElement).showPicker?.(); } catch {} }}
        className={`pr-9 [color-scheme:dark] cursor-pointer ${className}`}
      />
      <Calendar size={iconSize} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white z-10 pointer-events-none" />
    </div>
  );
}

export default function CreditorSummaryPage() {
  const [date, setDate] = useState("all");
  // ✅ Branch filter 
  const [selectedBranches, setSelectedBranches] = useState<string[]>([]);
  const [branchSearch, setBranchSearch] = useState("");
  const [showBranchFilter, setShowBranchFilter] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [creditorFilter, setCreditorFilter] = useState("all");
  const [isLoading, setIsLoading] = useState(true);
  const [credits, setCredits] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [allDates, setAllDates] = useState<string[]>([]);

  const fetchAll = useCallback(async () => {
    setIsLoading(true);
    try {
      const bData = await fetchBranches();
      let branchList: any[] = bData.map((b: any) => ({
        id: String(b.id ?? b.branch_id ?? b.code ?? ""),
        branch_name: b.branchName || b.bName || b.branch_name || b.name || b.branch || `Branch ${b.id ?? b.branch_id}`,
      })).filter((b: any) => b.id && b.id !== "undefined" && b.id !== "null");
      branchList = Array.from(new Map(branchList.map((b: any) => [String(b.id), b])).values());
      const getName = (id: any) => branchList.find((x: any) => String(x.id) === String(id))?.branch_name || `Branch ${id}`;
      const tryIds = Array.from(new Set([...branchList.map((b: any) => String(b.id)), "1","2","3","4","5","6","7","8","9","10","11","12","13","14","15","16","17","18","19","20"]));
      const chunks = await Promise.all(tryIds.map(async (id) => {
        const rows = await fetchCreditsByBranch(id);
        return rows.map((r: any) => ({
          ...r,
          _branchId: String(r.branch_id ?? id),
          _branchName: getName(String(r.branch_id ?? id)),
          _credit: numeric(r.credit_amount),
          _total: numeric(r.total_amount),
          _paid: numeric(r.paid_amount),
          _created: String(r.created_date || "").slice(0, 10),
          _promise: String(r.promise_date || "").slice(0, 10),
          _creditorKey: String(r.customer_name || "").trim().toLowerCase(),
        }));
      }));
      const seen = new Set<string>(); const all: any[] = [];
      chunks.flat().forEach((r: any) => {
        const k = r.id ? `id:${String(r.id)}` : `nob:${r._branchId}|${r.bill_number}|${r._credit}|${r.customer_name}`;
        if (seen.has(k)) return; seen.add(k); all.push(r);
      });
      setCredits(all);
      const foundIds = Array.from(new Set(all.map((r: any) => String(r._branchId))));
      const finalBranches = foundIds.map(fid => branchList.find((b: any) => String(b.id) === fid) || { id: fid, branch_name: `Branch ${fid}` });
      setBranches(finalBranches);
      
      setSelectedBranches(finalBranches.map((b: any) => String(b.id)));
      setAllDates(Array.from(new Set(all.map((r: any) => r._created).filter(Boolean))).sort().reverse().slice(0, 30));
    } finally { setIsLoading(false); }
  }, []);
  useEffect(() => { fetchAll(); }, [fetchAll]);

  // ✅ Branch filter functions
  const toggleBranch = (id: string) => {
    setSelectedBranches(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };
  const selectAllBranches = () => setSelectedBranches(branches.map((b: any) => String(b.id)));
  const clearAllBranches = () => setSelectedBranches([]);
  const isAllBranchesSelected = branches.length > 0 && selectedBranches.length === branches.length;

  const creditorList = useMemo(() => {
    const map = new Map<string, { name: string; count: number; total: number }>();
    credits.forEach((c: any) => {
      const key = String(c.customer_name || "").trim().toLowerCase();
      if (!key) return;
      const cur = map.get(key) || { name: String(c.customer_name || "").trim(), count: 0, total: 0 };
      cur.count += 1; cur.total += numeric(c.credit_amount);
      map.set(key, cur);
    });
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [credits]);

  // ✅ Branch Summary
  const branchSummary = useMemo(() => {
    const base = credits.filter((c: any) => {
      if (date !== "all" && c._created !== date) return false;
      if (creditorFilter !== "all" && c._creditorKey !== creditorFilter) return false;
      if (c._credit <= 0) return false;
      if (statusFilter === "overdue" && getCreditStatus(c._promise).label !== "Overdue") return false;
      if (statusFilter === "today" && c._promise !== getToday()) return false;
      if (statusFilter === "pending" && getCreditStatus(c._promise).label !== "Pending") return false;
      if (search) {
        const s = search.toLowerCase();
        const hay = `${c.customer_name} ${c.contact_number} ${c.vehicle_number} ${c.bill_number} ${c.product_name} ${c._branchName}`.toLowerCase();
        if (!hay.includes(s)) return false;
      }
      return true;
    });
    const map = new Map<string, { id: string; name: string; count: number; customers: Set<string>; totalCredit: number; totalAmount: number; totalPaid: number; overdueCount: number; overdueTotal: number }>();
    base.forEach((c: any) => {
      const cur = map.get(String(c._branchId)) || { id: String(c._branchId), name: c._branchName, count: 0, customers: new Set<string>(), totalCredit: 0, totalAmount: 0, totalPaid: 0, overdueCount: 0, overdueTotal: 0 };
      cur.count += 1;
      cur.customers.add(String(c.customer_name || "").toLowerCase().trim());
      cur.totalCredit += numeric(c._credit);
      cur.totalAmount += numeric(c._total);
      cur.totalPaid += numeric(c._paid);
      if (getCreditStatus(c._promise).label === "Overdue") { cur.overdueCount += 1; cur.overdueTotal += numeric(c._credit); }
      map.set(String(c._branchId), cur);
    });
  
    branches.forEach((b: any) => {
      if (!map.has(String(b.id))) map.set(String(b.id), { id: String(b.id), name: b.branch_name, count: 0, customers: new Set<string>(), totalCredit: 0, totalAmount: 0, totalPaid: 0, overdueCount: 0, overdueTotal: 0 });
    });
    return Array.from(map.values())
      .filter(b => !branchSearch || b.name.toLowerCase().includes(branchSearch.toLowerCase()))
      .sort((a, b) => b.totalCredit - a.totalCredit);
  }, [credits, branches, date, creditorFilter, statusFilter, search, branchSearch]);

  const filtered = useMemo(() => credits.filter((c: any) => {
    if (date !== "all" && c._created !== date) return false;
    // ✅ Branch filter 
    if (selectedBranches.length > 0 && !selectedBranches.includes(String(c._branchId))) return false;
    if (selectedBranches.length === 0) return false; // clear karoth mokuth pennanne na
    if (creditorFilter !== "all" && c._creditorKey !== creditorFilter) return false;
    if (c._credit <= 0) return false;
    if (statusFilter === "overdue" && getCreditStatus(c._promise).label !== "Overdue") return false;
    if (statusFilter === "today" && c._promise !== getToday()) return false;
    if (statusFilter === "pending" && getCreditStatus(c._promise).label !== "Pending") return false;
    if (search) {
      const s = search.toLowerCase();
      const hay = `${c.customer_name} ${c.contact_number} ${c.vehicle_number} ${c.bill_number} ${c.product_name} ${c._branchName}`.toLowerCase();
      if (!hay.includes(s)) return false;
    }
    return true;
  }).sort((a, b) => b._credit - a._credit), [credits, date, selectedBranches, creditorFilter, statusFilter, search]);

  const totalCredit = useMemo(() => filtered.reduce((t, r) => t + r._credit, 0), [filtered]);
  const totalAmount = useMemo(() => filtered.reduce((t, r) => t + r._total, 0), [filtered]);
  const totalPaid = useMemo(() => filtered.reduce((t, r) => t + r._paid, 0), [filtered]);
  const totalCustomers = useMemo(() => new Set(filtered.map((r: any) => String(r.customer_name || "").toLowerCase().trim())).size, [filtered]);
  const overdue = useMemo(() => filtered.filter((r) => getCreditStatus(r._promise).label === "Overdue"), [filtered]);
  const overdueTotal = useMemo(() => overdue.reduce((t, r) => t + r._credit, 0), [overdue]);

  const clearFilters = () => { setDate("all"); selectAllBranches(); setCreditorFilter("all"); setStatusFilter("all"); setSearch(""); setBranchSearch(""); };

  const exportCSV = () => {
    const head = "Bill No,Customer,Contact,Vehicle,Branch,Created Date,Promise Date,Status,Credit Amount,Total Amount,Paid Amount";
    const body = filtered.map((c: any) => [`"${c.bill_number || ""}"`, `"${c.customer_name || ""}"`, `"${c.contact_number || ""}"`, `"${c.vehicle_number || ""}"`, `"${c._branchName}"`, c._created, c._promise, getCreditStatus(c._promise).label, c._credit, c._total, c._paid].join(",")).join("\n");
    const blob = new Blob([head + "\n" + body], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `creditor-summary-${creditorFilter}-${date}.csv`; a.click();
  };

  const hasBranchFilter = !isAllBranchesSelected;

  return (
    <div className="min-h-screen bg-[#060913] p-4 sm:p-6 lg:p-8 font-sans text-xs text-slate-100">
      <style jsx global>{`
        input[type="date"] { color-scheme: dark !important; position: relative; }
        input[type="date"]::-webkit-inner-spin-button { -webkit-appearance: none !important; display: none !important; }
        input[type="date"]::-webkit-calendar-picker-indicator { display: none !important; -webkit-appearance: none !important; opacity: 0 !important; visibility: hidden !important; color: transparent !important; background: transparent !important; }
      `}</style>
      <div className="mx-auto max-w-[1280px] space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-white/[0.06] pb-6">
          <div>
            <Link href="/dashboard/account-summary/day-summary" className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white"><ArrowLeft size={12} /> Back to Day Summary</Link>
            <h1 className="mt-1 flex items-center gap-2 text-xl sm:text-2xl font-black tracking-wider uppercase">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30"><CreditCard size={18} /></span>
              Creditor Summary
            </h1>
            <p className="mt-1 text-slate-400">Sales Incomes page eke yatama thiyena All Credit Records table eka - okkoma branches</p>
            <div className="mt-2 flex items-center gap-1 text-[11px] text-slate-500"><span>Account Summary</span><ChevronRight size={12} /><span className="text-amber-400 font-bold">Creditor Summary</span></div>
          </div>
          <div className="flex gap-2 shrink-0">
            <button onClick={fetchAll} className="rounded-xl bg-amber-500 px-4 py-2.5 font-bold text-black hover:bg-amber-400">Refresh</button>
            <button onClick={exportCSV} className="flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 font-bold text-black hover:bg-slate-200"><Download size={14} /> Export CSV</button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/[0.06] bg-[#0B1226] p-4">
          <div className="flex items-center gap-2">
            <select value={date} onChange={e => setDate(e.target.value)} className="rounded-xl bg-slate-950 px-3 py-2.5 text-slate-200 ring-1 ring-white/10 focus:outline-none"><option value="all">All Dates</option>{allDates.map(d => <option key={d} value={d}>{d}</option>)}</select>
            <DateInput value={date === "all" ? "" : date} onChange={e => setDate(e.target.value || "all")} className="rounded-xl bg-slate-950 px-3 py-2.5 text-slate-100 ring-1 ring-white/10 focus:outline-none focus:ring-amber-500/50" />
          </div>

          {/* ✅ Branch Multi Filter Button */}
          <div className="relative">
            <button onClick={() => setShowBranchFilter(v => !v)} className={`flex items-center gap-2 rounded-xl px-3 py-2.5 ring-1 focus:outline-none ${hasBranchFilter ? "bg-amber-500/10 ring-amber-500/40 text-amber-300" : "bg-slate-950 ring-white/10 text-slate-200"}`}>
              <Building2 size={14} className="text-slate-400" />
              Branches ({selectedBranches.length}/{branches.length})
              <ChevronRight size={12} className={`transition ${showBranchFilter ? "rotate-90" : ""}`} />
            </button>
            {showBranchFilter && (
              <div className="absolute left-0 top-full mt-2 z-50 w-[280px] rounded-xl border border-white/10 bg-slate-950 p-3 shadow-2xl">
                <div className="relative mb-2">
                  <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input value={branchSearch} onChange={e => setBranchSearch(e.target.value)} placeholder="Search branch..." className="w-full rounded-lg bg-slate-900 py-2 pl-7 pr-3 ring-1 ring-white/10 focus:outline-none focus:ring-amber-500/50" />
                </div>
                <div className="flex gap-2 mb-2">
                  <button onClick={selectAllBranches} className="flex-1 rounded-lg bg-amber-500 py-1.5 text-[11px] font-bold text-black">Select All</button>
                  <button onClick={clearAllBranches} className="flex-1 rounded-lg bg-slate-800 py-1.5 text-[11px] font-bold">Clear All</button>
                </div>
                <div className="max-h-[220px] overflow-y-auto space-y-1">
                  {branchSummary.map(b => (
                    <label key={b.id} className="flex items-center gap-2 rounded-lg px-2 py-2 hover:bg-slate-900 cursor-pointer">
                      <input type="checkbox" checked={selectedBranches.includes(String(b.id))} onChange={() => toggleBranch(String(b.id))} className="accent-amber-500 h-4 w-4" />
                      <span className="flex-1 truncate font-bold">{b.name}</span>
                      <span className="text-[10px] text-slate-500">{b.count} bills</span>
                    </label>
                  ))}
                  {branchSummary.length === 0 && <p className="py-3 text-center text-slate-500">No branches found</p>}
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2"><Users size={14} className="text-amber-400" />
            <select value={creditorFilter} onChange={e => setCreditorFilter(e.target.value)} className="rounded-xl bg-slate-500/10 px-3 py-2.5 text-slate-200 ring-1 ring-amber-500/30 focus:outline-none">
              <option value="all" className="bg-slate-950">All Creditors ({creditorList.length})</option>
              {creditorList.map((c) => <option key={c.name.toLowerCase()} value={c.name.toLowerCase()} className="bg-slate-950 text-white">{c.name} - {c.count} bills - {fmt(c.total)}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-2"><Filter size={14} className="text-slate-400" />
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="rounded-xl bg-slate-950 px-3 py-2.5 text-slate-200 ring-1 ring-white/10 focus:outline-none">
              <option value="all">All Status</option><option value="overdue">Overdue Only</option><option value="today">Due Today</option><option value="pending">Pending Only</option>
            </select>
          </div>
          <div className="relative flex-1 min-w-[220px]"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search customer / vehicle / bill..." className="w-full rounded-xl bg-slate-950 py-2.5 pl-8 pr-3 ring-1 ring-white/10 focus:outline-none focus:ring-amber-500/50" /></div>
          {(creditorFilter !== "all" || statusFilter !== "all" || date !== "all" || hasBranchFilter || search) && <button onClick={clearFilters} className="rounded-xl bg-slate-800 px-3 py-2.5 font-bold hover:bg-slate-700">Clear Filters</button>}
        </div>

        {/* ✅ Selected Branches Chips */}
        {hasBranchFilter && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-slate-400">Selected Branches:</span>
            {branches.filter((b: any) => selectedBranches.includes(String(b.id))).map((b: any) => (
              <span key={b.id} className="flex items-center gap-1 rounded-full bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 text-[11px] font-bold text-amber-300">
                {b.branch_name}
                <button onClick={() => toggleBranch(String(b.id))}><X size={12} /></button>
              </span>
            ))}
            <button onClick={selectAllBranches} className="text-[11px] text-slate-400 underline">Show All</button>
          </div>
        )}

        {creditorFilter !== "all" && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
            <p className="font-bold">Showing only: <span className="text-amber-400 uppercase">{creditorList.find(c => c.name.toLowerCase() === creditorFilter)?.name}</span> - {filtered.length} bills</p>
            <p className="font-black text-amber-400 text-base">{fmt(totalCredit)}</p>
          </div>
        )}

        {isLoading ? <div className="flex justify-center py-16 text-slate-400"><Loader2 className="animate-spin" /> Loading...</div> : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.05] p-5">
                <p className="text-[10px] font-bold tracking-widest text-slate-400 uppercase flex items-center gap-2"><Wallet size={13} /> Total Credit • {date === "all" ? "All Dates" : date}</p>
                <p className="mt-3 text-2xl font-black text-amber-400">{fmt(totalCredit)}</p>
                <p className="mt-1 text-[10px] text-slate-500">{filtered.length} records • Nayata ganna mudal • {selectedBranches.length}/{branches.length} Branches</p>
              </div>
              <div className="rounded-2xl border border-white/[0.06] bg-[#0B1226] p-5">
                <p className="text-[10px] font-bold tracking-widest text-slate-500 uppercase flex items-center gap-2"><Users size={13} /> Total Customers</p>
                <p className="mt-3 text-2xl font-black text-white">{totalCustomers}</p>
                <p className="mt-1 text-[10px] text-slate-500">Wen wenama customers la</p>
              </div>
              <div className="rounded-2xl border border-red-500/20 bg-red-500/[0.05] p-5">
                <p className="text-[10px] font-bold tracking-widest text-slate-400 uppercase flex items-center gap-2"><AlertTriangle size={13} /> Overdue • Promise Date Pannala</p>
                <p className="mt-3 text-2xl font-black text-red-400">{fmt(overdueTotal)}</p>
                <p className="mt-1 text-[10px] text-slate-500">{overdue.length} bills overdue</p>
              </div>
              <div className="rounded-2xl border border-white/[0.06] bg-[#0B1226] p-5">
                <p className="text-[10px] font-bold tracking-widest text-slate-500 uppercase flex items-center gap-2"><TrendingUp size={13} /> Total Bill Amount</p>
                <p className="mt-3 text-2xl font-black text-white">{fmt(totalAmount)}</p>
                <p className="mt-1 text-[10px] text-slate-500">Paid {fmt(totalPaid)} • Credit {fmt(totalCredit)}</p>
              </div>
            </div>

            {/* ✅ BRANCH TABLE*/}
            <div className="rounded-2xl border border-white/[0.06] bg-[#0B1226] p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="flex items-center gap-2 font-bold uppercase tracking-wider"><Building2 size={14} className="text-amber-400" /> Branch Wise Summary</h3>
                  <p className="text-[10px] text-slate-500 mt-1">Branch eke checkbox eka tick / untick karanna • Row eka click kalama e branch eka witharak yata table eke pennawa</p>
                </div>
                <div className="flex gap-2">
                  <button onClick={selectAllBranches} className="rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-bold text-black">Select All</button>
                  <button onClick={clearAllBranches} className="rounded-lg bg-slate-800 px-3 py-1.5 text-[11px] font-bold">Clear All</button>
                </div>
              </div>

              <div className="relative mt-3 max-w-[300px]">
                <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
                <input value={branchSearch} onChange={e => setBranchSearch(e.target.value)} placeholder="Filter branch in table..." className="w-full rounded-xl bg-slate-950 py-2 pl-7 pr-3 ring-1 ring-white/10 focus:outline-none focus:ring-amber-500/50" />
              </div>

              <div className="overflow-x-auto mt-3 rounded-xl border border-white/[0.06]">
                <table className="w-full text-left border-collapse min-w-[800px]">
                  <thead><tr className="border-b border-white/[0.06] bg-slate-900/60 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    <th className="py-3 px-4 w-[40px]">
                      <button onClick={() => isAllBranchesSelected ? clearAllBranches() : selectAllBranches()}>
                        {isAllBranchesSelected ? <CheckSquare size={16} className="text-amber-400" /> : <Square size={16} />}
                      </button>
                    </th>
                    <th className="py-3 px-4">Branch</th><th className="py-3 px-4 text-center">Bills</th><th className="py-3 px-4 text-center">Customers</th><th className="py-3 px-4 text-right">Total Credit</th><th className="py-3 px-4 text-right">Overdue</th><th className="py-3 px-4 text-right">Paid</th><th className="py-3 px-4 text-center">Filter</th>
                  </tr></thead>
                  <tbody className="divide-y divide-white/[0.05] text-xs">
                    {branchSummary.map(b => {
                      const checked = selectedBranches.includes(String(b.id));
                      const isOnly = selectedBranches.length === 1 && checked;
                      return (
                        <tr key={b.id} onClick={() => setSelectedBranches([String(b.id)])} className={`cursor-pointer hover:bg-slate-900/70 ${checked ? "" : "opacity-50"}`}>
                          <td className="py-3 px-4" onClick={e => e.stopPropagation()}>
                            <input type="checkbox" checked={checked} onChange={() => toggleBranch(String(b.id))} className="accent-amber-500 h-4 w-4 cursor-pointer" />
                          </td>
                          <td className="py-3 px-4 font-bold">{b.name}</td>
                          <td className="py-3 px-4 text-center">{b.count}</td>
                          <td className="py-3 px-4 text-center">{b.customers.size}</td>
                          <td className="py-3 px-4 text-right font-black text-amber-400">{fmt(b.totalCredit)}</td>
                          <td className="py-3 px-4 text-right"><span className="text-red-400 font-bold">{fmt(b.overdueTotal)}</span><span className="text-[10px] text-slate-500 block">{b.overdueCount} bills</span></td>
                          <td className="py-3 px-4 text-right text-emerald-400">{fmt(b.totalPaid)}</td>
                          <td className="py-3 px-4 text-center">
                            <span className={`px-2 py-1 rounded-full text-[10px] font-bold ${isOnly ? "bg-amber-500 text-black" : "bg-slate-800 text-slate-300"}`}>
                              {isOnly ? "Showing Only" : "Click to Show Only"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot><tr className="border-t-2 border-amber-500/20 font-black"><td colSpan={2} className="py-3 px-4 text-right uppercase">Total ({branchSummary.length} Branches)</td><td className="py-3 px-4 text-center">{branchSummary.reduce((t, b) => t + b.count, 0)}</td><td className="py-3 px-4 text-center">{branchSummary.reduce((t, b) => t + b.customers.size, 0)}</td><td className="py-3 px-4 text-right text-amber-400">{fmt(branchSummary.reduce((t, b) => t + b.totalCredit, 0))}</td><td className="py-3 px-4 text-right text-red-400">{fmt(branchSummary.reduce((t, b) => t + b.overdueTotal, 0))}</td><td className="py-3 px-4 text-right text-emerald-400">{fmt(branchSummary.reduce((t, b) => t + b.totalPaid, 0))}</td><td /></tr></tfoot>
                </table>
              </div>
              {branchSummary.length === 0 && <p className="py-6 text-center text-slate-500">No branches found for this search.</p>}
            </div>

            <div className="rounded-2xl border border-amber-500/20 bg-[#0B1226] p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="flex items-center gap-2 font-bold uppercase tracking-wider"><CreditCard size={14} className="text-amber-400" /> All Credit Records - {hasBranchFilter ? `${selectedBranches.length} Branches Selected` : "All Branches"}</h3>
                  <p className="text-[10px] text-slate-500 mt-1">{filtered.length} records • Total Credit {fmt(totalCredit)} • <span className="text-red-400">{overdue.length} Overdue</span> • <span className="text-red-400">Overdue {fmt(overdueTotal)}</span></p>
                </div>
              </div>
              {filtered.length === 0 ? <p className="py-8 text-center text-slate-500">{selectedBranches.length === 0 ? "Branch ekak select karanna. Uda Branch Wise Summary table eke checkbox tick karanna." : "No credit records yet."}</p> : (
                <div className="overflow-x-auto mt-4 rounded-xl border border-white/[0.06] bg-[#090e1a]/50">
                  <table className="w-full text-left border-collapse min-w-[900px]">
                    <thead><tr className="border-b border-white/[0.06] bg-slate-900/60 text-[10px] font-bold text-slate-400 uppercase tracking-wider"><th className="py-3 px-4">Bill No</th><th className="py-3 px-4">Customer</th><th className="py-3 px-4">Contact</th><th className="py-3 px-4">Vehicle</th><th className="py-3 px-4">Branch</th><th className="py-3 px-4">Created Date</th><th className="py-3 px-4">Promise Date</th><th className="py-3 px-4">Status</th><th className="py-3 px-4 text-right">Credit Amount</th><th className="py-3 px-4 text-right">Total / Paid</th></tr></thead>
                    <tbody className="divide-y divide-white/[0.05] text-xs">
                      {filtered.map((r: any) => {
                        const st = getCreditStatus(r._promise);
                        return (
                          <tr key={r.id} className="hover:bg-slate-900/70">
                            <td className="py-3 px-4"><p className="font-bold">{r.bill_number || "-"}</p><p className="text-[10px] text-slate-500">{r.product_name || "-"}</p></td>
                            <td className="py-3 px-4 font-bold flex items-center gap-2"><span className="w-7 h-7 rounded-full bg-amber-500/15 text-amber-400 flex items-center justify-center font-black shrink-0">{(r.customer_name || "?").charAt(0).toUpperCase()}</span>{r.customer_name}</td>
                            <td className="py-3 px-4"><span className="flex items-center gap-1"><Phone size={10} className="text-slate-500" />{r.contact_number || "-"}</span></td>
                            <td className="py-3 px-4"><span className="px-2 py-1 bg-slate-900 border border-slate-700 rounded-lg font-bold flex items-center gap-1 w-fit"><Car size={10} />{r.vehicle_number || "-"}</span></td>
                            <td className="py-3 px-4 font-bold">{r._branchName}</td>
                            <td className="py-3 px-4">{r._created || "-"}</td>
                            <td className="py-3 px-4">{r._promise || "-"}</td>
                            <td className="py-3 px-4"><span className={`px-2 py-1 rounded-full border text-[10px] font-bold ${st.cls}`}>{st.label}</span></td>
                            <td className="py-3 px-4 text-right font-black text-amber-400">{fmt(r._credit)}</td>
                            <td className="py-3 px-4 text-right"><p className="text-slate-300">{fmt(r._total)}</p><p className="text-[10px] text-emerald-400">Paid {fmt(r._paid)}</p></td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot><tr className="border-t-2 border-amber-500/20 font-black"><td colSpan={8} className="py-3 px-4 text-right uppercase text-slate-300">Total Credit ({filtered.length})</td><td className="py-3 px-4 text-right text-amber-400">{fmt(totalCredit)}</td><td className="py-3 px-4 text-right">{fmt(totalAmount)}</td></tr></tfoot>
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