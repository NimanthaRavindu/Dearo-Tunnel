"use client";

import React, { Suspense, useEffect, useState, useMemo } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Calendar, CheckCircle2, DollarSign, FileText, Loader2, Plus, X, Hash, Tag, Eye, Receipt, BadgePercent, CreditCard, Search, User, Phone, Car, Pencil, Trash2, AlertTriangle, Save } from "lucide-react";

// ✅ sales_incomes table ekata match: id INT PK, bill_number VARCHAR NULL, branch_id INT
interface SalesIncomeItem {
  id: string;
  bill_number?: string | null;
  billNumber?: string | null;
  name: string;
  date: string;
  amount: number;
  discount: number;
  paid: number;
  credit: number;
  unit_price?: number;
  quantity?: number;
  branch_id?: string;
  created_at?: string;
}

interface SalesIncomeFormData {
  bill_number: string; name: string; date: string;
  unit_price: string; quantity: string; paid: string; credit: string;
}

interface RowEditData {
  bill_number: string;
  name: string;
  date: string;
  unit_price: string;
  quantity: string;
  amount: string;
  paid: string;
  credit: string;
  discount: string;
  customer_name: string;
  contact_number: string;
  vehicle_number: string;
  promise_date: string;
  credit_id: string;
}

interface ProductPrice { product_name: string; unit_price: number | null; category: string; }
interface CreditRecord {
  id: string; bill_number: string | null; product_name: string; customer_name: string;
  contact_number: string; promise_date: string; vehicle_number: string;
  credit_amount: number; total_amount: number; paid_amount: number; created_date: string;
  sales_income_id?: string | null; // ✅ Bill NULL ewata ID eken link karanna
}

const FALLBACK_PRICES: ProductPrice[] = [
  { product_name: "6*9", unit_price: 9000, category: "aggregate" },
  { product_name: "3/4", unit_price: 13000, category: "aggregate" },
  { product_name: "1 inches", unit_price: 12000, category: "aggregate" },
  { product_name: "1 1/2 inches", unit_price: 11000, category: "aggregate" },
  { product_name: "ABC", unit_price: 8000, category: "aggregate" },
  { product_name: "Chip", unit_price: 8000, category: "aggregate" },
  { product_name: "Dust", unit_price: 7000, category: "aggregate" },
  { product_name: "Mix", unit_price: 7500, category: "aggregate" },
  { product_name: "Quer Dust", unit_price: 5000, category: "aggregate" },
  { product_name: "Cucumber", unit_price: null, category: "vegetable" },
  { product_name: "Bell Pepper", unit_price: null, category: "vegetable" },
  { product_name: "Tomato", unit_price: null, category: "vegetable" },
  { product_name: "Gurkin", unit_price: null, category: "vegetable" },
  { product_name: "Carrot", unit_price: null, category: "vegetable" },
  { product_name: "Cabbage", unit_price: null, category: "vegetable" },
  { product_name: "Beans", unit_price: null, category: "vegetable" },
  { product_name: "Leeks", unit_price: null, category: "vegetable" },
];

function getToday(): string { return new Date().toISOString().split("T")[0]; }

function NoSpinnerInput({
  value, onChange, placeholder, name, className = "", disabled = false,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  name?: string;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      name={name}
      value={value}
      placeholder={placeholder}
      disabled={disabled}
      onChange={(e) => {
        const v = e.target.value.replace(/[^0-9.]/g, "");
        if (v.split(".").length > 2) return;
        onChange(v);
      }}
      onWheel={(e) => (e.target as HTMLInputElement).blur()}
      onKeyDown={(e) => {
        if (e.key === "ArrowUp" || e.key === "ArrowDown") e.preventDefault();
      }}
      className={`no-spinner ${className} ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
    />
  );
}

function SalesIncomesContent() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const branchId = params?.id as string;
  const selectedSalesId = searchParams.get("selected_sales_id");
  const selectedCapitalId = searchParams.get("selected_capital_id");

  const [incomes, setIncomes] = useState<SalesIncomeItem[]>([]);
  const [products, setProducts] = useState<ProductPrice[]>(FALLBACK_PRICES);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [filterDate, setFilterDate] = useState("");
  const [filterName, setFilterName] = useState("");
  const [credits, setCredits] = useState<CreditRecord[]>([]);
  const [creditSearch, setCreditSearch] = useState("");
  const [showCredits, setShowCredits] = useState(true);

  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [rowEditData, setRowEditData] = useState<RowEditData>({
    bill_number: "", name: "", date: "", unit_price: "", quantity: "",
    amount: "", paid: "", credit: "", discount: "",
    customer_name: "", contact_number: "", vehicle_number: "", promise_date: "", credit_id: "",
  });
  const [isRowSaving, setIsRowSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [formData, setFormData] = useState<SalesIncomeFormData>({
    bill_number: "", name: "", date: getToday(), unit_price: "", quantity: "", paid: "", credit: "",
  });

  const calculatedAmount = useMemo(() => {
    const up = Number(formData.unit_price) || 0;
    const qty = Number(formData.quantity) || 0;
    return up * qty;
  }, [formData.unit_price, formData.quantity]);
  const calculatedPaid = useMemo(() => Number(formData.paid || 0), [formData.paid]);
  const calculatedCredit = useMemo(() => Number(formData.credit || 0), [formData.credit]);

  // ✅ FINAL RULE 1: Discount = Amount - Paid ONLY. Credit eka mekata sambandha naa.
  const calculatedDiscountForm = useMemo(() => Math.max(0, calculatedAmount - calculatedPaid), [calculatedAmount, calculatedPaid]);
  const calculatedPayable = useMemo(() => calculatedPaid + calculatedCredit, [calculatedPaid, calculatedCredit]);

  const filteredIncomes = incomes.filter((item) => {
    const matchDate = filterDate ? item.date.slice(0, 10) === filterDate : true;
    const matchName = filterName ? item.name?.toLowerCase().includes(filterName.toLowerCase()) : true;
    return matchDate && matchName;
  });

  const fetchSalesIncomes = async () => {
    if (!branchId) return;
    try {
      setIsLoading(true); setErrorMessage("");
      const response = await fetch(`/api/expences/sales-incomes?branch_id=${encodeURIComponent(branchId)}`, { method: "GET", cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Failed to fetch sales incomes.");
      setIncomes(result.data || []);
    } catch (error) { setErrorMessage(error instanceof Error ? error.message : "Failed to load sales income records."); }
    finally { setIsLoading(false); }
  };

  const fetchCredits = async () => {
    if (!branchId) return;
    try {
      const res = await fetch(`/api/expences/sales-credits?branch_id=${encodeURIComponent(branchId)}`, { cache: "no-store" });
      const result = await res.json();
      if (result.success) setCredits(result.data || []);
    } catch { }
  };

  const fetchProducts = async () => {
    if (!branchId) return;
    try {
      const res = await fetch(`/api/expences/product-prices?branch_id=${encodeURIComponent(branchId)}`, { cache: "no-store" });
      const result = await res.json();
      if (result.success && result.data && result.data.length > 0) setProducts(result.data);
    } catch { }
  };

  useEffect(() => { if (branchId) { fetchSalesIncomes(); fetchProducts(); fetchCredits(); } }, [branchId]);

  const getAmountForItem = (item: SalesIncomeItem) => {
    const up = Number(item.unit_price ?? 0) || 0;
    const qty = Number(item.quantity ?? 0) || 0;
    if (up > 0 && qty > 0) return up * qty;
    return Number(item.amount || 0);
  };

  // ✅ FIX 1: Bill NULL (147 DUST wage) unath ID eken credit hoyanawa. Bill thiyenawanam Bill + Date eken.
  const getCreditByBill = (billNo?: string | null, item?: SalesIncomeItem) => {
    if (item) {
      const byId = credits.find((c) => c.sales_income_id && String(c.sales_income_id) === String(item.id));
      if (byId) return byId;
    }
    if (!billNo || billNo === "-") return undefined;
    const itemDate = item ? String(item.date || "").slice(0, 10) : "";
    const byBillAndDate = credits.find((c) => {
      if (String(c.bill_number || "").trim().toLowerCase() !== String(billNo).trim().toLowerCase()) return false;
      const cDate = String(c.created_date || "").slice(0, 10);
      if (itemDate && cDate && itemDate !== cDate) return false;
      return true;
    });
    if (byBillAndDate) return byBillAndDate;
    return credits.find((c) => String(c.bill_number || "").trim().toLowerCase() === String(billNo).trim().toLowerCase());
  };

  // ✅ FIX 2: sales_incomes.credit eka thamai source of truth. Bill NULL = manual credit eka ma.
  const getCreditAmountForItem = (item: SalesIncomeItem) => {
    const manual = Number(item.credit || 0);
    const byId = credits.find((c) => c.sales_income_id && String(c.sales_income_id) === String(item.id));
    if (byId) return Math.max(Number(byId.credit_amount || 0), manual);

    const billNo = String(item.bill_number || item.billNumber || "").trim().toLowerCase();
    // Bill NULL / "-" -> DUST 147 wage: manual 6500 ma return karanawa, 0 karanne naa
    if (!billNo || billNo === "-" || billNo === "null") return manual;

    const itemDate = String(item.date || "").slice(0, 10);
    const matched = credits.filter((c) => {
      if (String(c.bill_number || "").trim().toLowerCase() !== billNo) return false;
      const cDate = String(c.created_date || "").slice(0, 10);
      if (itemDate && cDate && itemDate !== cDate) return false;
      return true;
    });
    if (matched.length === 0) return manual;
    const fromTable = matched.reduce((t, c) => t + Number(c.credit_amount || 0), 0);

    // Duplicate bill: 1weni row ta table credit eka, 2weni row ta manual eka (4449 ge 10000 ayin wenne naa)
    const firstRowForBill = filteredIncomes.find((x) => String(x.bill_number || x.billNumber || "").trim().toLowerCase() === billNo && String(x.date || "").slice(0, 10) === itemDate);
    if (firstRowForBill && String(firstRowForBill.id) !== String(item.id)) {
      if (manual > 0 && manual !== fromTable) return manual;
      return 0;
    }
    return Math.max(fromTable, manual);
  };

  const filteredCredits = useMemo(() => {
    let list = credits;
    if (filterDate) list = list.filter((r) => (r.created_date || "").slice(0, 10) === filterDate);
    if (creditSearch) {
      const s = creditSearch.toLowerCase();
      list = list.filter((r) => (r.customer_name + r.contact_number + r.vehicle_number + (r.bill_number || "") + r.product_name).toLowerCase().includes(s));
    }
    return list;
  }, [credits, filterDate, creditSearch]);

  const creditTotal = useMemo(() => filteredCredits.reduce((t, r) => t + Number(r.credit_amount || 0), 0), [filteredCredits]);
  const creditOverdueCount = useMemo(() => filteredCredits.filter((r) => (r.promise_date || "").slice(0, 10) < getToday()).length, [filteredCredits]);
  const creditOverdueAmount = useMemo(() => filteredCredits.filter((r) => (r.promise_date || "").slice(0, 10) < getToday()).reduce((t, r) => t + Number(r.credit_amount || 0), 0), [filteredCredits]);

  // ✅ FIX 3: Orphan = income ekakma nathi credit witharak. Duplicate bill orphan newei.
  const orphanCredits = useMemo(() => {
    return filteredCredits.filter((c) => {
      if (c.sales_income_id && filteredIncomes.some((i) => String(i.id) === String(c.sales_income_id))) return false;
      const b = String(c.bill_number || "").trim().toLowerCase();
      if (!b || b === "-" || b === "null") return true;
      const cDate = String(c.created_date || "").slice(0, 10);
      const hasIncome = filteredIncomes.some((i) => {
        if (String(i.bill_number || i.billNumber || "").trim().toLowerCase() !== b) return false;
        if (filterDate && String(i.date || "").slice(0, 10) !== cDate) return false;
        return true;
      });
      return !hasIncome;
    });
  }, [filteredCredits, filteredIncomes, filterDate]);

  const orphanCreditTotal = useMemo(() => orphanCredits.reduce((t, c) => t + Number(c.credit_amount || 0), 0), [orphanCredits]);
  // ✅ FIX 4: Matched = income row walin ena credit. Total = Matched + Orphan
  const matchedCreditTotal = useMemo(() => filteredIncomes.reduce((t, item) => t + getCreditAmountForItem(item), 0), [filteredIncomes, credits]);
  const totalCreditTop = useMemo(() => matchedCreditTotal + orphanCreditTotal, [matchedCreditTotal, orphanCreditTotal]);

  const totalAmountRaw = filteredIncomes.reduce((total, item) => total + getAmountForItem(item), 0);
  const totalPaid = filteredIncomes.reduce((total, item) => total + Number(item.paid ?? 0), 0);
  const totalAmount = totalAmountRaw;
  // ✅ FINAL RULE 1: Total Discount = Total Amount - Total Paid
  const totalDiscount = Math.max(0, totalAmountRaw - totalPaid);

  const getCreditStatus = (promiseDate: string) => {
    const d = (promiseDate || "").slice(0, 10);
    const today = getToday();
    if (d < today) return { label: "Overdue", cls: "bg-red-500/15 text-red-400 border-red-500/30" };
    if (d === today) return { label: "Due Today", cls: "bg-amber-500/15 text-amber-400 border-amber-500/30" };
    return { label: "Pending", cls: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" };
  };

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = event.target;
    setFormData((previous) => ({ ...previous, [name]: value }));
    setErrorMessage("");
  };

  const handleNumberChange = (name: keyof SalesIncomeFormData, v: string) => {
    setFormData((prev) => ({ ...prev, [name]: v }));
    setErrorMessage("");
  };

  const handleAutoCredit = () => {
    const auto = Math.max(0, calculatedAmount - calculatedPaid);
    setFormData((prev) => ({ ...prev, credit: auto > 0 ? String(auto) : "" }));
  };

  const handleNameChange = (value: string) => {
    const found = products.find((p) => p.product_name.toLowerCase() === value.toLowerCase());
    setFormData((prev) => ({ ...prev, name: value, unit_price: found && found.unit_price != null ? String(found.unit_price) : "" }));
    setErrorMessage("");
  };

  const emptyRowEdit = (): RowEditData => ({
    bill_number: "", name: "", date: "", unit_price: "", quantity: "",
    amount: "", paid: "", credit: "", discount: "",
    customer_name: "", contact_number: "", vehicle_number: "", promise_date: "", credit_id: "",
  });

  const handleEditRow = (item: SalesIncomeItem) => {
    const billNo = item.bill_number || item.billNumber || "";
    const creditRec = getCreditByBill(billNo, item);
    const creditAmt = getCreditAmountForItem(item);
    const amt = getAmountForItem(item);
    // ✅ Discount = Amount - Paid ONLY
    const discountVal = Math.max(0, amt - Number(item.paid || 0));
    setEditingRowId(String(item.id));
    setRowEditData({
      bill_number: billNo || "",
      name: item.name || "",
      date: String(item.date || "").slice(0, 10) || getToday(),
      unit_price: String(item.unit_price ?? ""),
      quantity: String(item.quantity ?? ""),
      amount: String(amt),
      paid: String(item.paid ?? ""),
      credit: String(creditAmt),
      discount: String(discountVal),
      customer_name: creditRec?.customer_name || "",
      contact_number: creditRec?.contact_number || "",
      vehicle_number: creditRec?.vehicle_number || "",
      promise_date: creditRec ? String(creditRec.promise_date || "").slice(0, 10) : "",
      credit_id: creditRec ? String(creditRec.id) : "",
    });
    setErrorMessage(""); setSuccessMessage("");
  };

  const handleCancelRowEdit = () => {
    setEditingRowId(null);
    setRowEditData(emptyRowEdit());
  };

  const handleRowInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    if (name === "discount") return;
    setRowEditData((prev) => {
      const next = { ...prev, [name]: value };
      if (name === "unit_price" || name === "quantity") {
        const up = Number(name === "unit_price" ? value : prev.unit_price) || 0;
        const qty = Number(name === "quantity" ? value : prev.quantity) || 0;
        if (up > 0 && qty > 0) next.amount = String(up * qty);
      }
      // ✅ FINAL RULE 2: Credit wenas kalama Discount wenas wenne naa. Paid / Amount wenas kalama witharak Discount wenas wenawa.
      if (name === "paid" || name === "amount" || name === "unit_price" || name === "quantity") {
        const amt = Number(next.amount) || 0;
        const paid = Number(name === "paid" ? value : prev.paid) || 0;
        next.discount = String(Math.max(0, amt - paid));
      }
      return next;
    });
    setErrorMessage("");
  };

  const handleRowNumberChange = (name: keyof RowEditData, v: string) => {
    if (name === "discount") return;
    setRowEditData((prev) => {
      const next = { ...prev, [name]: v } as RowEditData;
      if (name === "unit_price" || name === "quantity") {
        const up = Number(name === "unit_price" ? v : prev.unit_price) || 0;
        const qty = Number(name === "quantity" ? v : prev.quantity) || 0;
        if (up > 0 && qty > 0) next.amount = String(up * qty);
      }
      // ✅ FINAL RULE 2: Credit wenas kalama Discount wenas wenne naa.
      if (name === "paid" || name === "amount" || name === "unit_price" || name === "quantity") {
        const amt = Number(next.amount) || 0;
        const paid = Number(name === "paid" ? v : prev.paid) || 0;
        next.discount = String(Math.max(0, amt - paid));
      }
      return next;
    });
    setErrorMessage("");
  };

  const handleRowNameChange = (value: string) => {
    const found = products.find((p) => p.product_name.toLowerCase() === value.toLowerCase());
    setRowEditData((prev) => ({
      ...prev,
      name: value,
      unit_price: found && found.unit_price != null ? String(found.unit_price) : prev.unit_price,
    }));
  };

  const handleSaveRow = async () => {
    if (!editingRowId) return;
    const bill_number = rowEditData.bill_number.trim();
    const name = rowEditData.name.trim();
    const unit_price = Number(rowEditData.unit_price);
    const quantity = Number(rowEditData.quantity);
    const amount = Number(rowEditData.amount);
    const paid = Number(rowEditData.paid);
    // ✅ Credit = MANUAL - oya type karapu agaya ma save wenawa, auto wenas wenne naa
    const credit = Number(rowEditData.credit);
    // ✅ Discount = Amount - Paid ONLY
    const discount = Math.max(0, amount - paid);

    if (!name || !rowEditData.date || !rowEditData.unit_price || !rowEditData.quantity) {
      setErrorMessage("Please complete Name, Date, Unit Price and Quantity."); return;
    }
    if (paid < 0) { setErrorMessage("Paid cannot be less than 0."); return; }
    if (paid > amount) { setErrorMessage("Paid cannot be greater than Amount."); return; }

    if (bill_number) {
      const dup = incomes.find((i) => String(i.id) !== String(editingRowId) && String(i.bill_number || i.billNumber || "").trim().toLowerCase() === bill_number.toLowerCase() && String(i.date || "").slice(0, 10) === rowEditData.date);
      if (dup) { setErrorMessage(`Bill ${bill_number} already exists on ${rowEditData.date}!`); return; }
    }

    try {
      setIsRowSaving(true); setErrorMessage("");
      const response = await fetch("/api/expences/sales-incomes", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: editingRowId, branch_id: branchId, bill_number: bill_number || null, name, date: rowEditData.date, unit_price, quantity, amount, discount, paid, credit }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) throw new Error(result.error || "Failed to update sales income.");

      try {
        const customerName = rowEditData.customer_name.trim() || "Unknown";
        if (rowEditData.credit_id) {
          if (credit > 0) {
            await fetch("/api/expences/sales-credits", {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                id: rowEditData.credit_id, branch_id: branchId, bill_number: bill_number || null,
                sales_income_id: editingRowId, // ✅ Bill NULL ewata ID eken save wenawa
                product_name: name, customer_name: customerName,
                contact_number: rowEditData.contact_number.trim(), vehicle_number: rowEditData.vehicle_number.trim(),
                promise_date: rowEditData.promise_date || null, credit_amount: credit,
                total_amount: amount, paid_amount: paid, created_date: rowEditData.date,
              }),
            });
          } else {
            await fetch(`/api/expences/sales-credits?id=${encodeURIComponent(rowEditData.credit_id)}`, { method: "DELETE" });
          }
        } else if (credit > 0) {
          await fetch("/api/expences/sales-credits", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              branch_id: branchId, bill_number: bill_number || null, product_name: name,
              sales_income_id: editingRowId, // ✅
              customer_name: customerName, contact_number: rowEditData.contact_number.trim(),
              vehicle_number: rowEditData.vehicle_number.trim(), promise_date: rowEditData.promise_date || null,
              credit_amount: credit, total_amount: amount, paid_amount: paid, created_date: rowEditData.date,
            }),
          });
        }
      } catch (creditErr) {
        console.error("Credit update failed (income saved):", creditErr);
      }

      setEditingRowId(null);
      setRowEditData(emptyRowEdit());
      setSuccessMessage(`Updated: Bill ${bill_number || "-"} | Amount LKR ${amount.toFixed(2)} | Paid LKR ${paid.toFixed(2)} | Credit LKR ${credit.toFixed(2)} | Discount LKR ${discount.toFixed(2)}`);
      window.setTimeout(() => setSuccessMessage(""), 4000);
      await fetchSalesIncomes(); await fetchCredits();
    } catch (error) {
      console.error("SaveRow failed:", error);
      setErrorMessage(error instanceof Error ? error.message : "Failed to update.");
    }
    finally { setIsRowSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      setIsDeleting(true);
      const res = await fetch(`/api/expences/sales-incomes?id=${encodeURIComponent(deleteId)}`, { method: "DELETE" });
      const result = await res.json();
      if (!res.ok || !result.success) throw new Error(result.error || "Failed to delete");
      if (editingRowId === deleteId) handleCancelRowEdit();
      setDeleteId(null); setSuccessMessage("Entry deleted successfully.");
      window.setTimeout(() => setSuccessMessage(""), 3000);
      await fetchSalesIncomes(); await fetchCredits();
    } catch (err: any) { setErrorMessage(err.message || "Failed to delete entry"); setDeleteId(null); }
    finally { setIsDeleting(false); }
  };

  const handleOpenCreditPage = () => {
    if (!formData.name.trim()) { setErrorMessage("First enter Product Name, then Add Credit."); return; }
    if (calculatedAmount <= 0) { setErrorMessage("First enter Unit Price and Quantity."); return; }
    const q = new URLSearchParams({
      bill_number: formData.bill_number.trim() || "",
      product_name: formData.name.trim(),
      date: formData.date,
      total_amount: String(calculatedAmount),
      paid_amount: String(calculatedPaid),
      credit_amount: String(calculatedCredit),
      quantity: formData.quantity,
      unit_price: formData.unit_price,
      discount: String(calculatedDiscountForm),
    });
    router.push(`/dashboard/branches/${branchId}/add-expenses/sales_incomes/credit?${q.toString()}`);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const bill_number = formData.bill_number.trim();
    const name = formData.name.trim();
    const unit_price = Number(formData.unit_price);
    const quantity = Number(formData.quantity);
    const paid = calculatedPaid;
    const amount = calculatedAmount;
    // ✅ Discount = Amount - Paid
    const discount = calculatedDiscountForm;
    // ✅ Credit = MANUAL
    const credit = calculatedCredit;

    if (!branchId || !name || !formData.date || !formData.unit_price || !formData.quantity) {
      setErrorMessage("Please complete Name, Date, Unit Price and Quantity."); return;
    }
    if (paid < 0) { setErrorMessage("Paid cannot be less than 0."); return; }
    if (paid > amount) { setErrorMessage("Paid cannot be greater than Amount."); return; }
    // ✅ Aluth entry ekedi Credit eka Discount ekata wada wadi nam block karanawa
    if (credit > discount) { setErrorMessage("Credit eka Discount (Amount - Paid) ta wada wadi wenna ba."); return; }

    if (bill_number) {
      const dup = incomes.find((i) => String(i.bill_number || i.billNumber || "").trim().toLowerCase() === bill_number.toLowerCase() && String(i.date || "").slice(0, 10) === formData.date);
      if (dup) { setErrorMessage(`Bill ${bill_number} already exists on ${formData.date}! Duplicate bill hadanna ba.`); return; }
    }
    if (isSubmitting) return;

    try {
      setIsSubmitting(true); setErrorMessage("");
      const response = await fetch("/api/expences/sales-incomes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ branch_id: branchId, bill_number: bill_number || null, name, date: formData.date, unit_price, quantity, amount, discount, paid, credit }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Failed to save sales income.");
      setFormData({ bill_number: "", name: "", date: getToday(), unit_price: "", quantity: "", paid: "", credit: "" });
      setSuccessMessage(`Saved: Amount LKR ${amount.toFixed(2)} | Paid LKR ${paid.toFixed(2)} | Credit LKR ${credit.toFixed(2)} | Discount LKR ${discount.toFixed(2)}`);
      window.setTimeout(() => setSuccessMessage(""), 4000);
      await fetchSalesIncomes(); await fetchCredits();
    } catch (error) { setErrorMessage(error instanceof Error ? error.message : "Failed to save sales income."); }
    finally { setIsSubmitting(false); }
  };

  const handleDeleteCredit = async (id: string) => {
    if (!confirm("Delete this credit record?")) return;
    try {
      const res = await fetch(`/api/expences/sales-credits?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      const result = await res.json();
      if (!res.ok || !result.success) throw new Error(result.error || "Failed to delete");
      await fetchCredits();
    } catch (err: any) { setErrorMessage(err.message || "Failed to delete credit"); }
  };

  const handleBack = () => {
    const queryParams = new URLSearchParams();
    if (selectedSalesId) queryParams.append("selected_sales_id", selectedSalesId);
    if (selectedCapitalId) queryParams.append("selected_capital_id", selectedCapitalId);
    router.push(`/dashboard/total-incomes${queryParams.toString() ? `?${queryParams}` : ""}`);
  };

  const clearFilters = () => { setFilterDate(""); setFilterName(""); setCreditSearch(""); };
  const deleteItem = incomes.find((x) => String(x.id) === String(deleteId));
  const inputCls = "w-full px-2 py-2 bg-slate-950 border border-amber-500/50 rounded-lg text-slate-100 text-xs focus:border-amber-400 focus:outline-none";

  return (
    <div className="min-h-screen bg-[#070a12] text-slate-100 p-6 sm:p-10 flex flex-col items-center relative overflow-hidden font-mono text-xs">
      <style jsx global>{`
        input.no-spinner::-webkit-outer-spin-button,
        input.no-spinner::-webkit-inner-spin-button {
          -webkit-appearance: none !important;
          margin: 0 !important;
          display: none !important;
        }
        input.no-spinner {
          -moz-appearance: textfield !important;
          appearance: textfield !important;
        }
        input[type="number"]::-webkit-outer-spin-button,
        input[type="number"]::-webkit-inner-spin-button {
          -webkit-appearance: none !important;
          margin: 0 !important;
          display: none !important;
        }
        input[type="number"] {
          -moz-appearance: textfield !important;
          appearance: textfield !important;
        }
        input[type="date"]::-webkit-inner-spin-button {
          -webkit-appearance: none !important;
          display: none !important;
        }
      `}</style>

      <div className="absolute top-0 left-1/4 w-[500px] h-[300px] bg-red-600/10 blur-[140px] pointer-events-none rounded-full" />
      <div className="w-full max-w-6xl space-y-6 relative z-10">
        <div className="flex items-center justify-between border-b border-slate-800/80 pb-6">
          <div className="flex items-center gap-4">
            <button type="button" onClick={handleBack} className="p-3 bg-slate-900/90 hover:bg-slate-800/90 rounded-xl transition-all duration-200 border border-slate-800 text-slate-400 hover:text-white shadow-lg" title="Back"><ArrowLeft size={16} /></button>
            <div>
              <h1 className="text-xl sm:text-2xl font-black tracking-wider uppercase text-slate-100">Branch Sales Incomes</h1>
              <p className="text-xs text-slate-400 mt-1">Record and manage direct sales revenue entries for Branch Unit #{branchId}</p>
            </div>
          </div>
        </div>

        {successMessage && (<div className="flex items-center gap-2 bg-emerald-950/40 border border-emerald-500/40 px-4 py-3 rounded-xl text-emerald-400"><CheckCircle2 size={16} /><span>{successMessage}</span></div>)}
        {errorMessage && (<div className="flex items-center justify-between gap-3 bg-red-950/40 border border-red-500/40 px-4 py-3 rounded-xl text-red-400"><span>{errorMessage}</span><button type="button" onClick={() => setErrorMessage("")} className="hover:text-red-200"><X size={15} /></button></div>)}

        <div className="p-6 rounded-2xl border shadow-2xl bg-[#0d1527]/60 border-slate-800">
          <h2 className="text-xs font-bold uppercase tracking-widest text-slate-200 mb-4 flex items-center gap-2"><Plus size={14} className="text-red-400" /> Add New Sales Income Entry</h2>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1.5"><label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5"><Receipt size={12} />Bill Number</label><input type="text" name="bill_number" value={formData.bill_number} onChange={handleInputChange} placeholder="Ex: B-001" className="w-full px-3.5 py-2.5 bg-slate-950/80 border border-slate-800 rounded-xl text-slate-200 focus:border-red-500/60 focus:outline-none transition-colors" /></div>
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5"><FileText size={12} />Name *</label>
              <input type="text" list="product-list" value={formData.name} onChange={(e) => handleNameChange(e.target.value)} required placeholder="Select / Type Name..." className="w-full px-3.5 py-2.5 bg-slate-950/80 border border-slate-800 rounded-xl text-slate-200 focus:border-red-500/60 focus:outline-none transition-colors" />
              <datalist id="product-list">
                <optgroup label="Aggregate">
                  {products.filter((p) => p.category === "aggregate").map((p) => (
                    <option key={p.product_name} value={p.product_name}>{p.unit_price != null ? `LKR ${Number(p.unit_price).toLocaleString()}` : ""}</option>
                  ))}
                </optgroup>
                <optgroup label="Vegetables - Manual Price">
                  {products.filter((p) => p.category === "vegetable").map((p) => (
                    <option key={p.product_name} value={p.product_name}>Manual Price</option>
                  ))}
                </optgroup>
              </datalist>
            </div>
            <div className="space-y-1.5"><label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5"><Calendar size={12} />Date</label><input type="date" name="date" value={formData.date} onChange={handleInputChange} required className="no-spinner w-full px-3.5 py-2.5 bg-slate-950/80 border border-slate-800 rounded-xl text-slate-200 focus:border-red-500/60 focus:outline-none transition-colors" /></div>
            <div className="space-y-1.5"><label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5"><Tag size={12} />Unit Price (LKR) - Auto</label>
              <NoSpinnerInput name="unit_price" value={formData.unit_price} onChange={(v) => handleNumberChange("unit_price", v)} placeholder="Auto / Manual" className="w-full px-3.5 py-2.5 bg-slate-950/80 border border-slate-800 rounded-xl text-slate-200 focus:border-red-500/60 focus:outline-none transition-colors" />
            </div>
            <div className="space-y-1.5"><label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5"><Hash size={12} />Quantity</label>
              <NoSpinnerInput name="quantity" value={formData.quantity} onChange={(v) => handleNumberChange("quantity", v)} placeholder="0" className="w-full px-3.5 py-2.5 bg-slate-950/80 border border-slate-800 rounded-xl text-slate-200 focus:border-red-500/60 focus:outline-none transition-colors" />
            </div>
            <div className="space-y-1.5"><label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5"><DollarSign size={12} />Amount (LKR) - Auto</label><div className="w-full px-3.5 py-2.5 bg-slate-900/80 border border-slate-800 rounded-xl text-emerald-400 font-black text-sm">LKR {calculatedAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div></div>
            <div className="space-y-1.5"><label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5"><DollarSign size={12} />Paid (LKR)</label>
              <NoSpinnerInput name="paid" value={formData.paid} onChange={(v) => handleNumberChange("paid", v)} placeholder="0.00" className="w-full px-3.5 py-2.5 bg-slate-950/80 border border-slate-800 rounded-xl text-slate-200 focus:border-red-500/60 focus:outline-none transition-colors" />
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5"><CreditCard size={12} />Credit (LKR) - MANUAL</label>
              <NoSpinnerInput name="credit" value={formData.credit} onChange={(v) => handleNumberChange("credit", v)} placeholder="Ex: 25000.00" className="w-full px-3.5 py-2.5 bg-amber-500/10 border border-amber-500/40 rounded-xl text-amber-400 font-black focus:border-amber-500 focus:outline-none transition-colors" />
              <button type="button" onClick={handleAutoCredit} className="text-[10px] font-bold text-amber-400 hover:text-amber-300 underline underline-offset-2">Auto Fill: Amount - Paid = LKR {(Math.max(0, calculatedAmount - calculatedPaid)).toLocaleString(undefined, { minimumFractionDigits: 2 })}</button>
              <p className="text-[10px] text-slate-500">Paid LKR {calculatedPaid.toLocaleString(undefined, { minimumFractionDigits: 2 })} + Credit LKR {calculatedCredit.toLocaleString(undefined, { minimumFractionDigits: 2 })} = LKR {calculatedPayable.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
            </div>
            <div className="space-y-1.5"><label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5"><BadgePercent size={12} />Discount (LKR) - Auto = Amount - Paid</label><div className="w-full px-3.5 py-2.5 bg-amber-500/10 border border-amber-500/30 rounded-xl text-amber-400 font-black text-sm">LKR {calculatedDiscountForm.toLocaleString(undefined, { minimumFractionDigits: 2 })}</div></div>
            <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2 mt-2">
              <button type="button" onClick={handleOpenCreditPage} className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-xl transition-all flex items-center gap-2 shadow-lg shadow-amber-500/20 active:scale-95"><CreditCard size={14} /><span>Add Credit Details</span></button>
              <button type="submit" disabled={isSubmitting} className="px-5 py-2.5 text-white font-bold rounded-xl transition-all flex items-center gap-2 shadow-lg active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed bg-red-600 hover:bg-red-500 shadow-red-600/20">{isSubmitting ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}<span>{isSubmitting ? "Saving..." : "Save Income Entry"}</span></button>
            </div>
          </form>
        </div>

        <div className="p-6 rounded-2xl bg-[#0d1527]/40 border border-slate-800 shadow-2xl space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div><h2 className="text-xs font-bold uppercase tracking-widest text-slate-200">Registered Sales Incomes Ledger</h2><p className="text-[10px] text-slate-500 mt-1">{filteredIncomes.length} records found {editingRowId && <span className="text-amber-400 font-bold">• Editing Row #{editingRowId}</span>}</p></div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2">
                <Search size={14} className="text-slate-400" />
                <input list="filter-product-list" value={filterName} onChange={(e) => setFilterName(e.target.value)} placeholder="Filter by Name... (3/4, Tomato)" className="px-3 py-2 bg-slate-50/80 border border-slate-800 rounded-xl text-slate-900 focus:border-red-500/60 focus:outline-none transition-colors w-56" />
                <datalist id="filter-product-list">
                  {products.map((p) => <option key={p.product_name} value={p.product_name} />)}
                </datalist>
              </div>
              <input id="filter-date" type="date" value={filterDate} onChange={(event) => setFilterDate(event.target.value)} className="no-spinner px-3 py-2 bg-slate-50/80 border border-slate-800 rounded-xl text-slate-900 focus:border-red-500/60 focus:outline-none transition-colors" />
              {(filterDate || filterName) && (<button type="button" onClick={clearFilters} className="px-3 py-2 text-slate-400 hover:text-red-400 border border-slate-800 hover:border-red-500/50 rounded-xl transition-colors text-[10px] font-bold">Clear Filter <X size={12} className="inline" /></button>)}
            </div>
          </div>

          {!isLoading && filteredIncomes.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-4"><p className="text-[10px] uppercase tracking-wider text-slate-500">Total Amount</p><p className="mt-1 text-lg font-black text-red-400">LKR {totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p><p className="text-[10px] text-slate-500 mt-1">Paid {totalPaid.toLocaleString(undefined, { minimumFractionDigits: 2 })} + Discount {totalDiscount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p></div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-4"><p className="text-[10px] uppercase tracking-wider text-slate-500">Total Paid</p><p className="mt-1 text-lg font-black text-emerald-400">LKR {totalPaid.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p></div>
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4"><p className="text-[10px] uppercase tracking-wider text-amber-400">Total Credit - Nayata Ganna Mudala (Manual)</p><p className="mt-1 text-lg font-black text-amber-400">LKR {totalCreditTop.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p><p className="text-[10px] text-slate-500 mt-1">Matched {matchedCreditTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })} + Orphan {orphanCreditTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p></div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-4"><p className="text-[10px] uppercase tracking-wider text-slate-500">Total Discount = Amount - Paid</p><p className="mt-1 text-lg font-black text-amber-400">LKR {totalDiscount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p></div>
            </div>
          )}

          {isLoading ? <div className="py-16 text-center flex flex-col items-center justify-center space-y-2"><Loader2 size={24} className="text-red-500 animate-spin" /><p className="text-slate-400">Loading branch entries...</p></div> : filteredIncomes.length === 0 ? <div className="py-16 text-center text-slate-500">{filterDate || filterName ? `No records found ${filterName ? `for "${filterName}"` : ""} ${filterDate ? `on ${filterDate}` : ""}.` : "No sales income records found for this branch."}</div> : (
            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#090e1a]/50">
              <table className="w-full text-left border-collapse">
                <thead><tr className="border-b border-slate-800 bg-slate-900/60 text-[10px] font-bold text-slate-400 uppercase tracking-wider"><th className="py-3 px-4">Bill No</th><th className="py-3 px-4">Name</th><th className="py-3 px-4">Date</th><th className="py-3 px-4 text-right">Unit Price</th><th className="py-3 px-4 text-right">Qty</th><th className="py-3 px-4 text-right">Amount (LKR)</th><th className="py-3 px-4 text-right">Paid (LKR)</th><th className="py-3 px-4 text-right">Credit (LKR)</th><th className="py-3 px-4 text-right">Discount (LKR)</th><th className="py-3 px-4">Credit Customer</th><th className="py-3 px-4 text-center">Action</th></tr></thead>
                <tbody className="divide-y divide-slate-800/50 text-xs">
                  {filteredIncomes.map((item) => {
                    const billNo = item.bill_number || item.billNumber || "-";
                    const creditRec = getCreditByBill(billNo, item);
                    const creditAmt = getCreditAmountForItem(item);
                    const amt = getAmountForItem(item);
                    // ✅ Discount = Amount - Paid ONLY
                    const rowDiscount = Math.max(0, amt - Number(item.paid || 0));
                    const isEditingRow = String(editingRowId) === String(item.id);

                    if (isEditingRow) {
                      return (
                        <tr key={item.id} className="bg-amber-500/10 border-2 border-amber-500/40 align-top">
                          <td className="py-3 px-2"><input name="bill_number" value={rowEditData.bill_number} onChange={handleRowInputChange} className={inputCls} placeholder="B-001" /></td>
                          <td className="py-3 px-2"><input list="row-product-list" value={rowEditData.name} onChange={(e) => handleRowNameChange(e.target.value)} className={inputCls} placeholder="Name" /><datalist id="row-product-list">{products.map((p) => <option key={p.product_name} value={p.product_name} />)}</datalist></td>
                          <td className="py-3 px-2"><input type="date" name="date" value={rowEditData.date} onChange={handleRowInputChange} className={`no-spinner ${inputCls}`} /></td>
                          <td className="py-3 px-2"><NoSpinnerInput name="unit_price" value={rowEditData.unit_price} onChange={(v) => handleRowNumberChange("unit_price", v)} className={inputCls} /></td>
                          <td className="py-3 px-2"><NoSpinnerInput name="quantity" value={rowEditData.quantity} onChange={(v) => handleRowNumberChange("quantity", v)} className={inputCls} /></td>
                          <td className="py-3 px-2"><NoSpinnerInput name="amount" value={rowEditData.amount} onChange={(v) => handleRowNumberChange("amount", v)} className={inputCls} /></td>
                          <td className="py-3 px-2"><NoSpinnerInput name="paid" value={rowEditData.paid} onChange={(v) => handleRowNumberChange("paid", v)} className={inputCls} /></td>
                          <td className="py-3 px-2"><NoSpinnerInput name="credit" value={rowEditData.credit} onChange={(v) => handleRowNumberChange("credit", v)} className={inputCls} /></td>
                          <td className="py-3 px-2"><NoSpinnerInput name="discount" value={rowEditData.discount} onChange={(v) => handleRowNumberChange("discount", v)} className={inputCls} disabled={true} /></td>
                          <td className="py-3 px-2">
                            <div className="space-y-1.5 min-w-[160px]">
                              <input name="customer_name" value={rowEditData.customer_name} onChange={handleRowInputChange} className={inputCls} placeholder="Customer Name" />
                              <input name="contact_number" value={rowEditData.contact_number} onChange={handleRowInputChange} className={inputCls} placeholder="Contact - 077..." />
                              <input name="vehicle_number" value={rowEditData.vehicle_number} onChange={handleRowInputChange} className={inputCls} placeholder="Vehicle - EP..." />
                              <input type="date" name="promise_date" value={rowEditData.promise_date} onChange={handleRowInputChange} className={`no-spinner ${inputCls}`} title="Promise Date" />
                              <p className="text-[9px] text-slate-500">Promise Date</p>
                            </div>
                          </td>
                          <td className="py-3 px-2 text-center">
                            <div className="flex flex-col gap-1.5">
                              <button type="button" onClick={handleSaveRow} disabled={isRowSaving} className="inline-flex items-center justify-center gap-1 px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[10px] font-black uppercase disabled:opacity-50">{isRowSaving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />} Save</button>
                              <button type="button" onClick={handleCancelRowEdit} disabled={isRowSaving} className="inline-flex items-center justify-center gap-1 px-3 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-[10px] font-black uppercase"><X size={12} /> Cancel</button>
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr key={item.id} className="hover:bg-slate-900/70 transition-colors">
                        <td className="py-3 px-4 font-bold text-slate-200">{billNo}</td>
                        <td className="py-3 px-4 font-bold text-slate-200">{item.name}</td>
                        <td className="py-3 px-4 text-slate-400">{item.date?.slice(0, 10)}</td>
                        <td className="py-3 px-4 text-right text-slate-300">LKR {Number(item.unit_price || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                        <td className="py-3 px-4 text-right text-slate-300">{Number(item.quantity || 0)}</td>
                        <td className="py-3 px-4 text-right font-black text-red-400">LKR {amt.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                        <td className="py-3 px-4 text-right font-black text-emerald-400">LKR {Number(item.paid ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                        <td className="py-3 px-4 text-right font-black text-amber-400">LKR {creditAmt.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                        <td className="py-3 px-4 text-right font-black text-amber-400">LKR {rowDiscount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                        <td className="py-3 px-4">
                          {creditRec ? (
                            <div>
                              <p className="font-bold text-amber-300 flex items-center gap-1"><User size={11} /> {creditRec.customer_name}</p>
                              <p className="text-[10px] text-slate-400 flex items-center gap-1"><Phone size={10} /> {creditRec.contact_number}</p>
                              <p className="text-[10px] text-slate-400 flex items-center gap-1"><Car size={10} /> {creditRec.vehicle_number}</p>
                            </div>
                          ) : (<span className="text-slate-600">-</span>)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5 flex-wrap">
                            <Link href={`/dashboard/branches/${branchId}/add-expenses/sales_incomes/${item.id}`} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-900 border border-slate-700 text-slate-300 rounded-lg text-[10px] font-black uppercase hover:bg-white hover:text-black transition-all">
                              <Eye size={12} /> View
                            </Link>
                            <button type="button" onClick={() => handleEditRow(item)} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-blue-600/20 border border-blue-500/40 text-blue-300 rounded-lg text-[10px] font-black uppercase hover:bg-blue-600 hover:text-white transition-all">
                              <Pencil size={12} /> Edit
                            </button>
                            <button type="button" onClick={() => setDeleteId(String(item.id))} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-red-600/20 border border-red-500/40 text-red-300 rounded-lg text-[10px] font-black uppercase hover:bg-red-600 hover:text-white transition-all">
                              <Trash2 size={12} /> Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="p-6 rounded-2xl bg-[#0d1527]/40 border border-amber-500/20 shadow-2xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-widest flex items-center gap-2"><CreditCard size={14} className="text-amber-400" /> All Credit Records - This Branch</h2>
              <p className="text-[10px] text-slate-500 mt-1">{filteredCredits.length} records • Total Credit LKR {creditTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })} • Matched {matchedCreditTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })} • Orphan {orphanCreditTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })} • <span className="text-red-400">{creditOverdueCount} Overdue</span> • <span className="text-red-400">Overdue LKR {creditOverdueAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span></p>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setShowCredits(!showCredits)} className="px-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-[10px] font-bold">{showCredits ? "Hide" : "Show"}</button>
              <input value={creditSearch} onChange={(e) => setCreditSearch(e.target.value)} placeholder="Search customer / vehicle / bill..." className="px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl focus:border-amber-500/60 focus:outline-none w-56" />
              <button type="button" onClick={handleOpenCreditPage} className="px-3 py-2 bg-amber-500 text-black font-bold rounded-xl flex items-center gap-1.5"><Plus size={13} /> Add Credit</button>
            </div>
          </div>
          {showCredits && (
            filteredCredits.length === 0 ? (
              <div className="py-10 text-center text-slate-500">No credit records yet. {filterDate ? `Date: ${filterDate}` : "Use Add Credit button above."}</div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#090e1a]/50">
                <table className="w-full text-left border-collapse">
                  <thead><tr className="border-b border-slate-800 bg-slate-900/60 text-[10px] font-bold text-slate-400 uppercase tracking-wider"><th className="py-3 px-4">Bill No</th><th className="py-3 px-4">Customer</th><th className="py-3 px-4">Contact</th><th className="py-3 px-4">Vehicle</th><th className="py-3 px-4">Created Date</th><th className="py-3 px-4">Promise Date</th><th className="py-3 px-4">Status</th><th className="py-3 px-4 text-right">Credit Amount</th><th className="py-3 px-4 text-right">Total / Paid</th><th className="py-3 px-4 text-center">Action</th></tr></thead>
                  <tbody className="divide-y divide-slate-800/50 text-xs">
                    {filteredCredits.map((r) => {
                      const st = getCreditStatus(r.promise_date);
                      return (
                        <tr key={r.id} className="hover:bg-slate-900/70">
                          <td className="py-3 px-4"><p className="font-bold">{r.bill_number || "-"}</p><p className="text-[10px] text-slate-500">{r.product_name}</p></td>
                          <td className="py-3 px-4 font-bold flex items-center gap-2"><span className="w-7 h-7 rounded-full bg-amber-500/15 text-amber-400 flex items-center justify-center font-black">{(r.customer_name || "?").charAt(0).toUpperCase()}</span>{r.customer_name}</td>
                          <td className="py-3 px-4">{r.contact_number}</td>
                          <td className="py-3 px-4"><span className="px-2 py-1 bg-slate-900 border border-slate-700 rounded-lg font-bold">{r.vehicle_number}</span></td>
                          <td className="py-3 px-4">{(r.created_date || "").slice(0, 10) || "-"}</td>
                          <td className="py-3 px-4">{(r.promise_date || "").slice(0, 10)}</td>
                          <td className="py-3 px-4"><span className={`px-2 py-1 rounded-full border text-[10px] font-bold ${st.cls}`}>{st.label}</span></td>
                          <td className="py-3 px-4 text-right font-black text-amber-400">LKR {Number(r.credit_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                          <td className="py-3 px-4 text-right"><p className="text-slate-300">LKR {Number(r.total_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</p><p className="text-[10px] text-emerald-400">Paid LKR {Number(r.paid_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</p></td>
                          <td className="py-3 px-4 text-center"><button type="button" onClick={() => handleDeleteCredit(r.id)} className="p-2 text-slate-400 hover:text-red-400 border border-slate-800 rounded-lg"><X size={13} /></button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-amber-500/20 font-black">
                      <td colSpan={7} className="py-3 px-4 text-right uppercase text-slate-300">Total Credit ({filteredCredits.length})</td>
                      <td className="py-3 px-4 text-right text-amber-400">LKR {creditTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                      <td colSpan={2} />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )
          )}
        </div>
      </div>

      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => !isDeleting && setDeleteId(null)}>
          <div className="w-full max-w-sm rounded-2xl bg-[#0d1527] border border-red-500/40 p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-red-500/15 text-red-400"><AlertTriangle size={20} /></span>
              <div><p className="font-black text-white uppercase">Delete Entry?</p><p className="text-[11px] text-slate-400">Me action eka undo karanna ba.</p></div>
            </div>
            {deleteItem && (
              <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-[11px] space-y-1">
                <p>Bill: <b className="text-white">{deleteItem.bill_number || deleteItem.billNumber || "-"}</b> • {deleteItem.name}</p>
                <p>Date: <b className="text-white">{String(deleteItem.date).slice(0, 10)}</b> • Amount: <b className="text-red-400">LKR {getAmountForItem(deleteItem).toLocaleString(undefined, { minimumFractionDigits: 2 })}</b></p>
              </div>
            )}
            <div className="flex gap-2">
              <button type="button" onClick={() => setDeleteId(null)} disabled={isDeleting} className="flex-1 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 rounded-xl font-bold">Cancel</button>
              <button type="button" onClick={handleDelete} disabled={isDeleting} className="flex-1 px-4 py-2.5 bg-red-600 hover:bg-red-500 rounded-xl font-bold flex items-center justify-center gap-2 disabled:opacity-50">{isDeleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} Yes, Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SalesIncomesFallback() {
  return (
    <div className="h-screen w-full flex flex-col items-center justify-center text-slate-500 bg-[#070a12] font-mono text-xs">
      <div className="h-5 w-5 border-2 border-red-500 border-t-transparent rounded-full animate-spin mb-2" />
      <p className="uppercase tracking-widest text-[10px]">Loading Revenue Ledger...</p>
    </div>
  );
}

export default function SalesIncomesPage() {
  return (<Suspense fallback={<SalesIncomesFallback />}><SalesIncomesContent /></Suspense>);
}