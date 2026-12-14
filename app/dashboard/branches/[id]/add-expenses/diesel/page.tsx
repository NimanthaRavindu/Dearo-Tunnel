"use client";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Droplets, Fuel, Plus, RefreshCw, Trash2, Wallet, PackagePlus, Save, CreditCard, Filter, X, Calendar, Eye, BarChart3, Banknote, Gauge } from "lucide-react";
import { useParams, useRouter } from "next/navigation";

type DieselExpense = { id: number; branch_id: string; date: string; machine: string; diesel: number | string; amount: number | string; payable: number | string; paid: number | string; };
type InitialAdd = { id?: number; branch_id?: string; date: string; diesel: number; amount: number };
type CardColor = "cyan" | "blue" | "orange" | "green" | "red" | "violet";
const machines = ["Komatsu","CAT","JCB","Excavator","Loader","Backhoe Loader","Wheel Loader","Breker Machine","Compressor","Tractor"];
const inputClass = "h-12 w-full rounded-xl border border-slate-600/80 bg-slate-800/80 px-4 text-sm text-white outline-none transition placeholder:text-slate-500 hover:border-slate-500 focus:border-cyan-400 focus:ring-4 focus:ring-cyan-500/10";
const numberValue = (v: any) => Number(v || 0);
const formatNumber = (v: any) => Number(v || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const DIESEL_PRICE = 397;


function DateInput({ value, onChange, className = "", iconSize = 16 }: { value: string; onChange: (e: React.ChangeEvent<HTMLInputElement>) => void; className?: string; iconSize?: number; }) {
  return (
    <div className="relative">
      <input
        type="date" value={value} onChange={onChange}
        onClick={(e) => { try { (e.currentTarget as HTMLInputElement).showPicker?.(); } catch {} }}
        className={`pr-10 [color-scheme:dark] cursor-pointer ${className}`}
      />
      <Calendar size={iconSize} className="absolute right-3 top-1/2 -translate-y-1/2 text-white z-10 pointer-events-none" />
    </div>
  );
}

export default function DieselExpensesPage() {
  const params = useParams(); const router = useRouter();
  const branchId = Array.isArray(params?.id)? params.id[0] : String(params?.id || "");
  const [expenses, setExpenses] = useState<DieselExpense[]>([]);
  const [loading, setLoading] = useState(false); const [saving, setSaving] = useState(false); const [savingInitial, setSavingInitial] = useState(false);
  const [initialDieselStock, setInitialDieselStock] = useState(0); const [initialTotalAmount, setInitialTotalAmount] = useState(0);
  const [initialDate, setInitialDate] = useState<string | null>(null);
  const [tempInitialDiesel, setTempInitialDiesel] = useState(""); const [tempInitialAmount, setTempInitialAmount] = useState("");
  const [tempInitialDate, setTempInitialDate] = useState(new Date().toISOString().slice(0,10));
  const [isInitialSet, setIsInitialSet] = useState(false);
  const [selectedMachine, setSelectedMachine] = useState(""); const [otherMachine, setOtherMachine] = useState("");
  const [date, setDate] = useState(""); const [diesel, setDiesel] = useState(""); const [payable, setPayable] = useState(""); const [paid, setPaid] = useState("");
  const [showInitialSummary, setShowInitialSummary] = useState(false);
  const [initialHistory, setInitialHistory] = useState<InitialAdd[]>([]);
  const [initialFilterDate, setInitialFilterDate] = useState("");
  const [pastDate, setPastDate] = useState(""); const [pastDiesel, setPastDiesel] = useState(""); const [pastAmount, setPastAmount] = useState("");
  const [savingPast, setSavingPast] = useState(false);
  const [filterDate, setFilterDate] = useState(""); const [filterMachine, setFilterMachine] = useState("");

  const mapHistory = (arr: any[]) => (arr || [])
    .filter((h: any) => !h.branch_id || String(h.branch_id) === String(branchId)) 
    .map((h: any) => ({
      id: h.id,
      branch_id: h.branch_id,
      date: String(h.stock_date || h.initial_date || h.date || "").slice(0,10),
      diesel: Number(h.added_diesel ?? h.total_diesel ?? h.diesel ?? 0),
      amount: Number(h.added_amount ?? h.total_amount ?? h.amount ?? 0),
    }));

  const loadExpenses = async () => {
    if (!branchId) return;
    try { setLoading(true);
      const res = await fetch(`/api/expences/diesel?branch_id=${encodeURIComponent(branchId)}`, { cache: "no-store" });
      const data = await res.json(); if (!res.ok) throw new Error(data.error);
      setExpenses((data.expenses || []).filter((e:any)=> String(e.branch_id)===String(branchId)));
      if (data.summary) {
        const d = Number(data.summary.totalDiesel || 0); const a = Number(data.summary.totalAmount || 0);
        setInitialDieselStock(d); setInitialTotalAmount(a); setIsInitialSet(d > 0 || a > 0);
        setInitialDate(data.summary.initialDate || null);
      }
      if (Array.isArray(data.history)) {
        setInitialHistory(mapHistory(data.history));
      }
    } catch (e) { console.error(e); } finally { setLoading(false); }
  };
  const loadInitialHistory = async () => {
    if (!branchId) return;
    try {
      const r = await fetch(`/api/expences/diesel?branch_id=${encodeURIComponent(branchId)}&type=history`, { cache: "no-store" });
      if (!r.ok) return; const j = await r.json();
      const arr = Array.isArray(j) ? j : (Array.isArray(j.history) ? j.history : []);
      setInitialHistory(mapHistory(arr));
    } catch {}
  };
  useEffect(() => {
    setExpenses([]); setInitialHistory([]); setInitialDieselStock(0); setInitialTotalAmount(0); setIsInitialSet(false); setInitialDate(null);
    if (branchId) { loadExpenses(); loadInitialHistory(); }
  }, [branchId]);
  useEffect(() => {
    if (!showInitialSummary) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setShowInitialSummary(false); };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  }, [showInitialSummary]);

  useEffect(() => {
    const d = Number(tempInitialDiesel || 0);
    if (d > 0) setTempInitialAmount(String(d * DIESEL_PRICE));
  }, [tempInitialDiesel]);

  useEffect(() => {
    const d = Number(diesel || 0);
    if (d > 0) setPayable(String(d * DIESEL_PRICE));
  }, [diesel]);

  const resetForm = () => { setSelectedMachine(""); setOtherMachine(""); setDate(""); setDiesel(""); setPayable(""); setPaid(""); };

  const handleAddInitial = async () => {
    const d = Number(tempInitialDiesel); const a = Number(tempInitialAmount);
    if (!d || d <= 0) return alert("Enter Initial Diesel");
    if (!Number.isFinite(a) || a < 0) return alert("Enter Initial Amount");
    if (!tempInitialDate) return alert("Initial Date eka denna");
    try { setSavingInitial(true);
      const res = await fetch("/api/expences/diesel", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ branch_id: branchId, initialDiesel: d, initialAmount: a, addedDiesel: d, addedAmount: a, stockDate: tempInitialDate, initialDate: tempInitialDate, action: "set_initial" }) });
      const data = await res.json(); if (!res.ok) throw new Error(data.error);
      setInitialDieselStock(Number(data.totalDiesel || 0)); setInitialTotalAmount(Number(data.totalAmount || 0)); setIsInitialSet(true);
      if (!initialDate) setInitialDate(tempInitialDate);
      await loadInitialHistory(); setTempInitialDiesel(""); setTempInitialAmount(""); setTempInitialDate(new Date().toISOString().slice(0,10)); await loadExpenses();
    } catch (e) { alert((e as Error).message); } finally { setSavingInitial(false); }
  };

  const handleAddPastInitial = async () => {
    const d = Number(pastDiesel); const a = Number(pastAmount);
    if (!pastDate) return alert("Date eka denna"); if (!d || d <= 0) return alert("Diesel eka denna"); if (!Number.isFinite(a) || a < 0) return alert("Amount eka denna");
    try { setSavingPast(true);
      const res = await fetch(`/api/expences/diesel`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ branch_id: branchId, addedDiesel: d, addedAmount: a, stockDate: pastDate, action: "add_past" }) });
      if (!res.ok) throw new Error("Save une na"); setPastDate(""); setPastDiesel(""); setPastAmount(""); await loadInitialHistory(); await loadExpenses();
    } catch (e) { alert((e as Error).message); } finally { setSavingPast(false); }
  };
  const handleDeletePast = async (id?: number) => {
    if (!id || id === 0 || !confirm("Me past entry eka ain karannada?")) return;
    await fetch(`/api/expences/diesel?id=${id}&branch_id=${branchId}&type=history`, { method: "DELETE" }); await loadInitialHistory(); await loadExpenses();
  };

  const filteredExpenses = useMemo(() => expenses.filter(item => {
    const d = item.date?.slice(0, 10); return (!filterMachine || item.machine === filterMachine) && (!filterDate || d === filterDate);
  }), [expenses, filterDate, filterMachine]);

  const totalUsedDiesel = useMemo(() => expenses.reduce((s, i) => s + numberValue(i.diesel), 0), [expenses]);
  const totalPayable = useMemo(() => expenses.reduce((s, i) => s + numberValue(i.payable), 0), [expenses]);
  const fDiesel = useMemo(() => filteredExpenses.reduce((s, i) => s + numberValue(i.diesel), 0), [filteredExpenses]);
  const fPayable = useMemo(() => filteredExpenses.reduce((s, i) => s + numberValue(i.payable), 0), [filteredExpenses]);
  const isFiltered = Boolean(filterDate || filterMachine);
  const activeDieselUsed = isFiltered? fDiesel : totalUsedDiesel;
  const activePayable = isFiltered? fPayable : totalPayable;
  const formDiesel = numberValue(diesel); const formPayable = numberValue(payable); const formPaid = numberValue(paid);

  const originalInitialDiesel = initialDieselStock;
  const originalInitialAmount = initialTotalAmount;
  const displayDieselUsed = activeDieselUsed + formDiesel;
  const displayRemainingDiesel = Math.max(0, originalInitialDiesel - displayDieselUsed);
  const displayInitialDiesel = displayRemainingDiesel;
  const displayTotalDiesel = originalInitialDiesel;
  const displayTotalAmount = activePayable + formPayable;
  const displayInitialAmountRemaining = Math.max(0, originalInitialAmount - displayTotalAmount);
  const displayRemainingBalance = displayInitialAmountRemaining;

  const branchHistory = useMemo(() => initialHistory.filter(h => !h.branch_id || String(h.branch_id) === String(branchId)), [initialHistory, branchId]);

  const effectiveHistory: InitialAdd[] = useMemo(() => {
    if (branchHistory.length === 0 && initialDieselStock > 0) return [{ id: 0, branch_id: branchId, date: initialDate || new Date().toISOString().slice(0,10), diesel: initialDieselStock, amount: initialTotalAmount }];
    return branchHistory;
  }, [branchHistory, initialDieselStock, initialTotalAmount, initialDate, branchId]);
  const filteredHistory = useMemo(() => {
    const sorted = [...effectiveHistory].sort((a, b) => String(b.date).localeCompare(String(a.date)));
    return sorted.filter(h => !initialFilterDate || String(h.date).slice(0,10) === initialFilterDate);
  }, [effectiveHistory, initialFilterDate]);
  const totalInitialHistoryDiesel = useMemo(() => effectiveHistory.reduce((s, h) => s + numberValue(h.diesel), 0), [effectiveHistory]);
  const totalInitialHistoryAmount = useMemo(() => effectiveHistory.reduce((s, h) => s + numberValue(h.amount), 0), [effectiveHistory]);
  const dateWiseSummary = useMemo(() => {
    const map = new Map<string, { date: string; diesel: number; amount: number; paid: number; count: number; machines: Set<string> }>();
    expenses.forEach((item) => {
      const d = String(item.date || "").slice(0, 10) || "-";
      const cur = map.get(d) || { date: d, diesel: 0, amount: 0, paid: 0, count: 0, machines: new Set<string>() };
      cur.diesel += numberValue(item.diesel); cur.amount += numberValue(item.payable ?? item.amount); cur.paid += numberValue(item.paid); cur.count += 1; if (item.machine) cur.machines.add(item.machine); map.set(d, cur);
    }); return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [expenses]);
  const machineWiseSummary = useMemo(() => {
    const map = new Map<string, { machine: string; diesel: number; amount: number; count: number }>();
    expenses.forEach((item) => { const key = item.machine || "-"; const cur = map.get(key) || { machine: key, diesel: 0, amount: 0, count: 0 }; cur.diesel += numberValue(item.diesel); cur.amount += numberValue(item.payable ?? item.amount); cur.count += 1; map.set(key, cur); });
    return Array.from(map.values()).sort((a, b) => b.diesel - a.diesel);
  }, [expenses]);
  const clearFilters = () => { setFilterDate(""); setFilterMachine(""); };
  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!isInitialSet) return alert("Set Initial Stock first");
    if (!selectedMachine) return alert("Select machine"); if (!date) return alert("Select date");
    if (formDiesel <= 0) return alert("Valid diesel"); if (formPaid > formPayable) return alert("Paid > Payable");
    const m = selectedMachine === "Other Machine"? otherMachine.trim() : selectedMachine; if (!m) return alert("Enter other machine");
    try { setSaving(true);
      const res = await fetch("/api/expences/diesel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ branch_id: branchId, date, machine: m, diesel: formDiesel, payable: formPayable, paid: formPaid }) });
      const data = await res.json(); if (!res.ok) throw new Error(data.error); resetForm(); await loadExpenses();
    } catch (err) { alert((err as Error).message); } finally { setSaving(false); }
  };
  const handleDelete = async (id: number) => { if (!confirm("Delete?")) return; const res = await fetch(`/api/expences/diesel?id=${id}`, { method: "DELETE" }); if (res.ok) await loadExpenses(); };

  return (
    <main className="min-h-screen bg-slate-950 p-4 text-white md:p-6">
      <style jsx global>{`
        input[type="date"] { color-scheme: dark !important; position: relative; }
        input[type="date"]::-webkit-inner-spin-button { -webkit-appearance: none !important; display: none !important; }
        input[type="date"]::-webkit-calendar-picker-indicator { display: none !important; -webkit-appearance: none !important; opacity: 0 !important; visibility: hidden !important; color: transparent !important; background: transparent !important; }
        input[type="number"]::-webkit-outer-spin-button, input[type="number"]::-webkit-inner-spin-button { -webkit-appearance: none !important; margin: 0 !important; display: none !important; }
        input[type="number"] { -moz-appearance: textfield !important; appearance: textfield !important; }
      `}</style>
      <div className="mx-auto max-w-7xl space-y-5">
        <button onClick={() => router.back()} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-bold hover:bg-slate-800"><ArrowLeft size={16}/> Back</button>
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-700/80 bg-slate-900 p-5 shadow-xl">
          <div className="flex items-center gap-4"><div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-500/10 text-cyan-400"><Fuel size={29}/></div><div><h1 className="text-2xl font-black tracking-tight">Diesel Expenses</h1><p className="text-sm text-slate-400">Live Preview •  Diesel Price Rs. {DIESEL_PRICE}/L • Branch: {branchId}</p></div></div>
          <button onClick={() => { loadExpenses(); loadInitialHistory(); }} className="h-11 inline-flex items-center gap-2 rounded-xl border border-slate-600 bg-slate-800 px-5 text-sm font-bold hover:bg-slate-700"><RefreshCw size={17} className={loading? "animate-spin" : ""}/>Refresh</button>
        </header>

        <section className="rounded-3xl border border-cyan-500/30 bg-slate-900 p-5 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="text-sm font-black uppercase tracking-wider flex items-center gap-2"><PackagePlus size={18} className="text-cyan-400"/>Initial Stock</h2>
            <button onClick={async () => { await loadInitialHistory(); setShowInitialSummary(true); }} className="h-10 inline-flex items-center gap-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 px-4 text-sm font-bold"><Eye size={16}/> View Summary</button>
          </div>
          <div className="grid gap-4 md:grid-cols-[1fr_1fr_1fr_auto]">
            <Field label="Initial Date"><DateInput value={tempInitialDate} onChange={e => setTempInitialDate(e.target.value)} className={inputClass}/></Field>
            <Field label="Initial Diesel (L)"><input type="number" value={tempInitialDiesel} onChange={e => setTempInitialDiesel(e.target.value)} placeholder="e.g. 745" className={inputClass}/></Field>
            <Field label={`Initial Amount (Rs.) • Auto: Diesel x ${DIESEL_PRICE}`}><input type="number" value={tempInitialAmount} onChange={e => setTempInitialAmount(e.target.value)} placeholder="Auto" className={`${inputClass} bg-cyan-950/30 border-cyan-500/30`}/></Field>
            <button onClick={handleAddInitial} disabled={savingInitial} className="h-12 self-end inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-6 font-bold hover:bg-cyan-500 disabled:opacity-40">{savingInitial? <RefreshCw size={17} className="animate-spin"/> : <Save size={17}/>}Add Stock</button>
          </div>
          {isInitialSet && <div className="mt-4 flex flex-wrap gap-2 text-xs"><span className="rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 px-3 py-1.5 font-bold">✓ Initial Date: {initialDate || "-"}</span><span className="rounded-full bg-slate-800 border border-slate-700 px-3 py-1.5">Initial: {formatNumber(displayInitialDiesel)} L / Rs. {formatNumber(displayInitialAmountRemaining)}</span><span className="rounded-full bg-slate-800 border border-slate-700 px-3 py-1.5">Used: {formatNumber(displayDieselUsed)} L</span><span className="rounded-full bg-orange-500/10 border border-orange-500/20 text-orange-300 px-3 py-1.5 font-bold">Remaining: {formatNumber(displayRemainingDiesel)} L • Total: {formatNumber(displayTotalDiesel)} L</span></div>}
        </section>

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <SummaryCard title="Initial Diesel" subtitle={initialDate ? `Stock Date • ${initialDate}` : ""} value={`${formatNumber(displayInitialDiesel)} L`} icon={<Fuel size={22}/>} color="violet"/>
          <SummaryCard title="Total Diesel" subtitle="Original Stock" value={`${formatNumber(displayTotalDiesel)} L`} icon={<Fuel size={22}/>} color="red"/>
          <SummaryCard title="Diesel Used" subtitle={isFiltered ? `Filtered: ${formatNumber(fDiesel)} L` : "All expenses"} value={`${formatNumber(displayDieselUsed)} L`} icon={<Droplets size={22}/>} color="cyan"/>
          <SummaryCard title="Remaining Diesel" subtitle="Initial - Used" value={`${formatNumber(displayRemainingDiesel)} L`} icon={<Gauge size={22}/>} color="orange"/>
          <SummaryCard title="Initial Amount" subtitle={`Original Rs. ${formatNumber(originalInitialAmount)}`} value={`Rs. ${formatNumber(displayInitialAmountRemaining)}`} icon={<Banknote size={22}/>} color="violet"/>
          <SummaryCard title="Total Amount" subtitle={isFiltered ? `Filtered payable` : "Payable total"} value={`Rs. ${formatNumber(displayTotalAmount)}`} icon={<Wallet size={22}/>} color="blue"/>
          <SummaryCard title="Remaining Balance" subtitle="Initial Amount eke ithuru gana • Same" value={`Rs. ${formatNumber(displayRemainingBalance)}`} icon={<CreditCard size={22}/>} color="green"/>
        </section>

        <section className="rounded-3xl border border-slate-700/80 bg-slate-900 overflow-hidden shadow-xl">
          <div className="border-b border-slate-700/80 bg-slate-800/30 px-6 py-5 flex flex-wrap justify-between gap-3"><div><h2 className="text-xl font-black">Add Diesel Expense</h2><p className="text-xs text-slate-400 mt-1"> Diesel x Rs. {DIESEL_PRICE} </p></div>{formDiesel > 0 && <div className="rounded-xl bg-cyan-500/10 border border-cyan-500/20 px-4 py-2 text-xs font-bold text-cyan-300">Live: Remaining {formatNumber(displayRemainingDiesel)} L • Balance Rs. {formatNumber(displayRemainingBalance)} • Total Diesel {formatNumber(displayTotalDiesel)} L</div>}</div>
          <form onSubmit={handleSubmit} className="space-y-6 p-6">
            <div className="grid gap-6 md:grid-cols-2">
              <Field label="Machine"><select value={selectedMachine} onChange={e => { setSelectedMachine(e.target.value); if (e.target.value!== "Other Machine") setOtherMachine(""); }} className={inputClass}><option value="">Select Machine</option>{machines.map(m => <option key={m} value={m}>{m}</option>)}<option value="Other Machine">Other Machine</option></select>{selectedMachine === "Other Machine" && <input value={otherMachine} onChange={e => setOtherMachine(e.target.value)} placeholder="Other machine name" className={`${inputClass} mt-3`}/>}</Field>
              <Field label="Date"><DateInput value={date} onChange={e => setDate(e.target.value)} className={inputClass}/></Field>
            </div>
            <div className="grid gap-6 md:grid-cols-3">
              <Field label="Diesel Quantity (L)"><input type="number" min="0" step="0.01" value={diesel} onChange={e => setDiesel(e.target.value)} placeholder="0.00" className={inputClass}/></Field>
              <Field label="Payable Amount (Rs.)"><input type="number" value={payable} onChange={e => setPayable(e.target.value)} placeholder="0.00" className={inputClass}/></Field>
              <Field label="Paid Amount (Rs.)"><input type="number" value={paid} onChange={e => setPaid(e.target.value)} placeholder="0.00" className={inputClass}/></Field>
            </div>
            <div className="flex justify-end border-t border-slate-700/80 pt-6"><button type="submit" disabled={saving ||!isInitialSet} className="h-12 inline-flex items-center gap-2 rounded-xl bg-cyan-600 px-7 font-bold hover:bg-cyan-500 disabled:opacity-40">{saving? <RefreshCw size={18} className="animate-spin"/> : <Plus size={18}/>}Save Expense</button></div>
          </form>
        </section>

        <section className="rounded-3xl border border-slate-700/80 bg-slate-900 overflow-hidden shadow-xl">
          <div className="p-5 border-b border-slate-700/80 space-y-4">
            <div className="flex justify-between items-center"><h2 className="font-black text-lg">Records</h2><span className="text-sm bg-slate-800 px-3 py-1 rounded-xl">{filteredExpenses.length} / {expenses.length} Records</span></div>
            <div className="flex flex-wrap gap-3 p-3 rounded-2xl bg-slate-800/50 border border-slate-700/50">
              <div className="flex items-center gap-2"><Filter size={14} className="text-slate-400"/><span className="text-xs font-bold text-slate-400 uppercase">Filter:</span></div>
              <select value={filterMachine} onChange={e=>setFilterMachine(e.target.value)} className="h-9 rounded-lg border border-slate-600 bg-slate-900 px-3 text-xs outline-none"><option value="">All Machines</option>{machines.map(m=> <option key={m} value={m}>{m}</option>)}</select>
              <DateInput value={filterDate} onChange={e=>setFilterDate(e.target.value)} iconSize={14} className="h-9 rounded-lg border border-slate-600 bg-slate-900 px-3 text-xs outline-none text-white" />
              {isFiltered && <button onClick={clearFilters} className="h-9 inline-flex items-center gap-1 rounded-lg bg-red-500/20 text-red-400 border border-red-500/30 px-3 text-xs font-bold"><X size={12}/>Clear</button>}
            </div>
          </div>
          <div className="overflow-x-auto"><table className="w-full min-w-[900px]"><thead className="bg-slate-800/80"><tr className="text-xs text-slate-400 uppercase"><th className="px-5 py-4 text-left">Date</th><th className="px-5 py-4 text-left">Machine</th><th className="px-5 py-4 text-right">Diesel</th><th className="px-5 py-4 text-right">Payable</th><th className="px-5 py-4 text-right">Paid</th><th className="px-5 py-4 text-right">Balance</th><th className="px-5 py-4 text-center">Action</th></tr></thead><tbody>{filteredExpenses.length===0 ? <tr><td colSpan={7} className="px-5 py-10 text-center text-sm text-slate-500">No records</td></tr> : filteredExpenses.map(item => { const p = numberValue(item.payable); const pd = numberValue(item.paid); return <tr key={item.id} className="border-b border-slate-800 hover:bg-slate-800/40"><td className="px-5 py-4 text-sm">{item.date?.slice(0, 10)}</td><td className="px-5 py-4 font-semibold">{item.machine}</td><td className="px-5 py-4 text-right">{formatNumber(item.diesel)}</td><td className="px-5 py-4 text-right font-bold text-blue-400">Rs. {formatNumber(p)}</td><td className="px-5 py-4 text-right font-bold text-green-400">Rs. {formatNumber(pd)}</td><td className="px-5 py-4 text-right font-bold text-red-400">Rs. {formatNumber(Math.max(0, p - pd))}</td><td className="px-5 py-4 text-center"><button onClick={() => handleDelete(item.id)} className="h-9 w-9 inline-flex items-center justify-center rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20"><Trash2 size={16}/></button></td></tr> })}</tbody></table></div>
        </section>
      </div>

      {showInitialSummary && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm overflow-y-auto" onClick={() => setShowInitialSummary(false)}>
          <div className="w-full max-w-2xl my-6 rounded-3xl border border-slate-700 bg-[#0d1527] shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/80 px-6 py-4">
              <div className="flex items-center gap-3"><div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-cyan-500/10 text-cyan-400"><BarChart3 size={20}/></div><div><h2 className="text-base font-black uppercase tracking-wider">Initial Stock Summary</h2><p className="text-[11px] text-slate-500 mt-0.5">Branch • {branchId} • {expenses.length} Records • {dateWiseSummary.length} Days {initialDate ? `• Initial: ${initialDate}` : ""}</p></div></div>
              <button onClick={() => setShowInitialSummary(false)} className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-500 text-white font-black hover:bg-red-600"><X size={16}/></button>
            </div>
            <div className="max-h-[70vh] overflow-y-auto p-6 space-y-5">
              {initialDate && <div className="flex items-center gap-2 rounded-xl border border-cyan-500/20 bg-cyan-500/5 px-4 py-2.5 text-xs"><span className="text-slate-400">Initial Date:</span><span className="font-black text-cyan-300">{initialDate}</span><span className="text-slate-500">|</span><span>{formatNumber(originalInitialDiesel)} L</span><span className="text-slate-500">|</span><span>Rs. {formatNumber(originalInitialAmount)}</span><span className="text-slate-500">|</span><span>Branch: {branchId}</span></div>}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-2xl border border-violet-500/20 bg-violet-500/5 p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Initial Diesel</p><p className="mt-2 text-lg font-black text-violet-300">{formatNumber(displayInitialDiesel)} L</p><p className="text-[10px] text-slate-500 mt-1">Ithuru gana</p></div>
                <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Total Diesel</p><p className="mt-2 text-lg font-black text-red-300">{formatNumber(displayTotalDiesel)} L</p><p className="text-[10px] text-slate-500 mt-1">Original Stock</p></div>
                <div className="rounded-2xl border border-orange-500/20 bg-orange-500/5 p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Diesel Used</p><p className="mt-2 text-lg font-black text-orange-300">{formatNumber(totalUsedDiesel)} L</p><p className="text-[10px] text-slate-500 mt-1">Table eke ekathuwa</p></div>
                <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Remaining Balance</p><p className="mt-2 text-lg font-black text-emerald-300">Rs. {formatNumber(displayRemainingBalance)}</p><p className="text-[10px] text-slate-500 mt-1">Initial Amount ithuru = Same</p></div>
              </div>
              <div><div className="flex justify-between text-[11px] font-bold text-slate-400 mb-2"><span>Used {originalInitialDiesel > 0 ? Math.round((totalUsedDiesel / originalInitialDiesel) * 100) : 0}%</span><span>Remaining {originalInitialDiesel > 0 ? Math.round((displayRemainingDiesel / originalInitialDiesel) * 100) : 0}%</span></div><div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-all" style={{ width: `${originalInitialDiesel > 0 ? Math.min(100, (totalUsedDiesel / originalInitialDiesel) * 100) : 0}%` }} /></div></div>
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3"><h3 className="text-xs font-black uppercase tracking-widest text-cyan-300">Initial Add History • Date Wise • Branch {branchId}</h3><div className="flex items-center gap-2"><DateInput value={initialFilterDate} onChange={e=>setInitialFilterDate(e.target.value)} iconSize={14} className="h-9 rounded-lg border border-slate-600 bg-slate-900 px-3 text-xs outline-none text-white" />{initialFilterDate && <button onClick={()=>setInitialFilterDate("")} className="h-9 px-3 rounded-lg bg-red-500/20 text-red-400 border border-red-500/30 text-xs font-bold flex items-center gap-1"><X size={12}/>Clear</button>}<span className="rounded-lg bg-cyan-500/15 text-cyan-300 px-2.5 py-1 text-[11px] font-bold">{filteredHistory.length} Entries • Branch {branchId}</span></div></div>
                <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 mb-3"><h4 className="text-xs font-black uppercase tracking-widest text-amber-300">Kalin Add Karapu Ewa • Manual Add • Branch {branchId}</h4><p className="text-[11px] text-slate-400 mt-1">Kalin add karapu ewa date ekka methana danna. Meka danata branch eke Total Diesel ekata witharai add wenawa.</p><div className="grid grid-cols-3 gap-2 mt-3"><div><label className="text-[10px] font-bold text-slate-400 uppercase">Date</label><DateInput value={pastDate} onChange={e => setPastDate(e.target.value)} iconSize={14} className="h-10 w-full rounded-xl border border-slate-600 bg-slate-800 px-3 text-sm outline-none text-white" /></div><div><label className="text-[10px] font-bold text-slate-400 uppercase">Diesel (L)</label><input type="number" value={pastDiesel} onChange={e => setPastDiesel(e.target.value)} placeholder="331" className="h-10 w-full rounded-xl border border-slate-600 bg-slate-800 px-3 text-sm outline-none" /></div><div><label className="text-[10px] font-bold text-slate-400 uppercase">Amount (Rs)</label><input type="number" value={pastAmount} onChange={e => setPastAmount(e.target.value)} placeholder="131407" className="h-10 w-full rounded-xl border border-slate-600 bg-slate-800 px-3 text-sm outline-none" /></div></div><button onClick={handleAddPastInitial} disabled={savingPast} className="mt-3 w-full h-10 rounded-xl bg-amber-500 font-black text-xs uppercase tracking-wider text-black hover:bg-amber-400 disabled:opacity-40">{savingPast ? "Saving..." : "+ Add Past Entry"}</button><p className="text-[11px] text-slate-500 mt-2">History Total (This Branch): {formatNumber(totalInitialHistoryDiesel)} L / Rs. {formatNumber(totalInitialHistoryAmount)} • DB Total: {formatNumber(originalInitialDiesel)} L / Rs. {formatNumber(originalInitialAmount)}</p></div>
                {filteredHistory.length === 0 ? <p className="rounded-2xl border border-slate-800 bg-slate-900/50 px-4 py-6 text-center text-sm text-slate-500">Me branch eke Initial Add History na.</p> : <div className="overflow-hidden rounded-2xl border border-cyan-500/20"><table className="w-full text-sm"><thead className="bg-slate-900"><tr className="text-left text-[10px] uppercase tracking-wider text-slate-500"><th className="px-4 py-3">Date</th><th className="px-4 py-3 text-right">Initial Diesel</th><th className="px-4 py-3 text-right">Initial Amount</th><th className="px-4 py-3"></th></tr></thead><tbody className="divide-y divide-slate-800/70">{filteredHistory.map((h, i) => <tr key={`${h.id}-${i}`} className="hover:bg-slate-800/40"><td className="px-4 py-3 font-bold">{String(h.date).slice(0,10)} {h.id === 0 && <span className="ml-1 rounded bg-cyan-500/20 text-cyan-300 px-1.5 py-0.5 text-[9px]">CURRENT STOCK</span>}</td><td className="px-4 py-3 text-right font-bold text-cyan-300">{formatNumber(h.diesel)} L</td><td className="px-4 py-3 text-right font-bold">Rs. {formatNumber(h.amount)}</td><td className="px-4 py-3 text-right">{h.id !== 0 && h.id !== undefined && <button onClick={() => handleDeletePast(h.id)} className="h-7 w-7 inline-flex items-center justify-center rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20"><Trash2 size={13}/></button>}</td></tr>)}</tbody><tfoot className="bg-slate-900"><tr className="font-black"><td className="px-4 py-3 text-slate-400">Total (History - This Branch)</td><td className="px-4 py-3 text-right text-cyan-300">{formatNumber(totalInitialHistoryDiesel)} L</td><td className="px-4 py-3 text-right">Rs. {formatNumber(totalInitialHistoryAmount)}</td><td></td></tr></tfoot></table></div>}
              </div>
              <div><div className="flex items-center justify-between mb-3"><h3 className="text-xs font-black uppercase tracking-widest text-slate-400">Date Wise Summary • Diesel Used • Branch {branchId}</h3><span className="rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-bold">{dateWiseSummary.length} Days</span></div>{dateWiseSummary.length === 0 ? <p className="rounded-2xl border border-slate-800 bg-slate-900/50 px-4 py-6 text-center text-sm text-slate-500">Thama records na</p> : <div className="overflow-hidden rounded-2xl border border-slate-800"><table className="w-full text-sm"><thead className="bg-slate-900"><tr className="text-left text-[10px] uppercase tracking-wider text-slate-500"><th className="px-4 py-3">Date</th><th className="px-4 py-3 text-center">Records</th><th className="px-4 py-3 text-right">Diesel</th><th className="px-4 py-3 text-right">Amount</th></tr></thead><tbody className="divide-y divide-slate-800/70">{dateWiseSummary.map((row) => <tr key={row.date} className="hover:bg-slate-800/40"><td className="px-4 py-3"><p className="font-bold">{row.date}</p><p className="text-[11px] text-slate-500">{Array.from(row.machines).slice(0, 2).join(", ")}{row.machines.size > 2 ? ` +${row.machines.size - 2} more` : ""}</p></td><td className="px-4 py-3 text-center"><span className="rounded-lg bg-slate-800 px-2 py-1 text-[11px] font-bold">{row.count}</span></td><td className="px-4 py-3 text-right font-bold text-cyan-300">{formatNumber(row.diesel)} L</td><td className="px-4 py-3 text-right font-bold">Rs. {formatNumber(row.amount)}</td></tr>)}</tbody><tfoot className="bg-slate-900"><tr className="font-black"><td className="px-4 py-3 text-slate-400">Total</td><td className="px-4 py-3 text-center">{expenses.length}</td><td className="px-4 py-3 text-right text-cyan-300">{formatNumber(totalUsedDiesel)} L</td><td className="px-4 py-3 text-right">Rs. {formatNumber(totalPayable)}</td></tr></tfoot></table></div>}</div>
              <div><h3 className="text-xs font-black uppercase tracking-widest text-slate-400 mb-3">Machine Wise</h3><div className="space-y-2">{machineWiseSummary.map((m) => <div key={m.machine} className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/50 px-4 py-3"><div><p className="font-bold text-sm">{m.machine}</p><p className="text-[11px] text-slate-500">{m.count} records</p></div><div className="text-right"><p className="font-black text-cyan-300 text-sm">{formatNumber(m.diesel)} L</p><p className="text-[11px] text-slate-400">Rs. {formatNumber(m.amount)}</p></div></div>)}</div></div>
            </div>
            <div className="flex gap-2 border-t border-slate-800 bg-slate-900/80 px-6 py-4"><button onClick={() => setShowInitialSummary(false)} className="flex-1 rounded-xl bg-cyan-500 py-3 text-xs font-black uppercase tracking-wider text-slate-950 hover:bg-cyan-400">Close</button><button onClick={() => window.print()} className="rounded-xl border border-slate-700 px-5 py-3 text-xs font-bold hover:bg-slate-800">Print</button></div>
          </div>
        </div>
      )}
    </main>
  );
}
function SummaryCard({ title, subtitle, value, icon, color }: { title: string; subtitle: string; value: string; icon: React.ReactNode; color: CardColor; }) {
  const s: any = { cyan: { b: "border-cyan-500/25", i: "bg-cyan-500/10 text-cyan-400", v: "text-cyan-300" }, blue: { b: "border-blue-500/25", i: "bg-blue-500/10 text-blue-400", v: "text-blue-300" }, orange: { b: "border-orange-500/25", i: "bg-orange-500/10 text-orange-400", v: "text-orange-300" }, green: { b: "border-green-500/25", i: "bg-green-500/10 text-green-400", v: "text-green-300" }, red: { b: "border-red-500/25", i: "bg-red-500/10 text-red-400", v: "text-red-300" }, violet: { b: "border-violet-500/25", i: "bg-violet-500/10 text-violet-400", v: "text-violet-300" } };
  const c = s[color]; return (<div className={`rounded-2xl border bg-slate-900 p-5 shadow-lg hover:-translate-y-0.5 transition ${c.b}`}><div className="flex justify-between gap-3"><div className="min-w-0"><p className="text-[13px] font-bold leading-tight">{title}</p><p className="text-[11px] text-slate-500 mt-1 leading-tight">{subtitle}</p><h2 className={`mt-3 text-[19px] font-black leading-tight break-words ${c.v}`}>{value}</h2></div><span className={`h-10 w-10 shrink-0 flex items-center justify-center rounded-xl ${c.i}`}>{icon}</span></div></div>);
}
function Field({ label, children }: { label: string; children: React.ReactNode; }) { return (<label className="block"><span className="mb-2 block text-xs font-bold uppercase tracking-wide text-slate-400">{label}</span>{children}</label>); }