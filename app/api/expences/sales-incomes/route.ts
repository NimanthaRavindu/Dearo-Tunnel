import { NextResponse } from "next/server";
import { db } from "@/lib/db";

interface SalesIncomeRequestBody {
  branch_id?: string | number;
  bill_number?: string | null;
  name?: string;
  amount?: number | string;
  credit?: number | string;
  paid?: number | string;
  discount?: number | string;
  unit_price?: number | string;
  quantity?: number | string;
  date?: string;
  id?: string | number;
}

function extractBranchId(request: Request): string | null {
  try {
    const url = new URL(request.url);
    const urlParts = url.pathname.split("/");
    const branchIndex = urlParts.indexOf("branches");
    if (branchIndex !== -1 && urlParts[branchIndex + 1]) return urlParts[branchIndex + 1];
  } catch (error) { console.error("Error extracting branch ID from URL:", error); }
  return null;
}

function isValidDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsedDate = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === date;
}

function formatDate(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value ?? "").slice(0, 10);
}

let hasPaidColumn: boolean | null = null;
async function checkPaidColumn(): Promise<boolean> {
  if (hasPaidColumn !== null) return hasPaidColumn;
  try {
    const [rows]: any = await db.query(`SHOW COLUMNS FROM sales_incomes LIKE 'paid'`);
    hasPaidColumn = rows && rows.length > 0;
  } catch { hasPaidColumn = false; }
  return hasPaidColumn ?? false;
}

function normalizeRow(r: any) {
  const unit_price = Number(r.unit_price || 0);
  const quantity = Number(r.quantity || 0);
  const amount = unit_price > 0 && quantity > 0 ? unit_price * quantity : Number(r.amount || 0);
  const paid = Number(r.paid ?? 0);
  const credit = Number(r.credit ?? 0);
  const safeCredit = Math.min(credit, Math.max(0, amount - paid));
  const safePaid = Math.min(paid, amount);
  const discount = Math.max(0, amount - safePaid - safeCredit);
  return { amount, discount, paid: safePaid, credit: safeCredit };
}

function validateAndCompute(body: SalesIncomeRequestBody) {
  const unit_price = Number(body.unit_price ?? 0);
  const quantity = Number(body.quantity ?? 0);
  let amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount === 0) amount = unit_price * quantity;
  const paid = Number(body.paid ?? 0);
  const credit = Number(body.credit ?? 0);
  if (!Number.isFinite(unit_price) || unit_price < 0) return { error: "Unit price must be valid." };
  if (!Number.isFinite(quantity) || quantity <= 0) return { error: "Quantity must be > 0." };
  if (!Number.isFinite(amount) || amount < 0) return { error: "Amount must be valid." };
  if (!Number.isFinite(paid) || paid < 0) return { error: "Paid must be valid." };
  if (paid > amount) return { error: "Paid cannot be greater than Amount." };
  if (!Number.isFinite(credit) || credit < 0) return { error: "Credit must be valid." };
  if (paid + credit > amount) return { error: `Paid (${paid}) + Credit (${credit}) = ${paid + credit} cannot be greater than Amount (${amount}).` };
  const discount = Math.max(0, amount - paid - credit);
  return { unit_price, quantity, amount, paid, credit, discount };
}

// ✅ Sales page eke logic eka ma - credit object ekath return karanawa (duplicate ganne nathuwa)
function getEffectiveCreditObj(income: any, credits: any[], amount: number): any | null {
  const billNo = String(income.bill_number || "").trim().toLowerCase();
  const itemDate = String(income.date || "").slice(0, 10);
  if (!billNo || billNo === "-" || billNo === "null") return null;
  const allByBill = credits.filter((c) => String(c.bill_number || "").trim().toLowerCase() === billNo);
  if (allByBill.length === 0) return null;
  if (itemDate) {
    const byBillDateUnder = allByBill.find((c) => {
      const cDate = String(c.created_date || "").slice(0, 10);
      return cDate === itemDate && Number(c.credit_amount || 0) > 0 && Number(c.credit_amount || 0) <= amount;
    });
    if (byBillDateUnder) return byBillDateUnder;
  }
  const underAmount = allByBill
    .filter((c) => Number(c.credit_amount || 0) > 0 && Number(c.credit_amount || 0) <= amount)
    .sort((a: any, b: any) => Number(b.credit_amount || 0) - Number(a.credit_amount || 0));
  if (underAmount.length > 0) return underAmount[0];
  const byId = credits.find((c) => c.sales_income_id && String(c.sales_income_id) === String(income.id));
  if (byId && Number(byId.credit_amount || 0) > 0 && Number(byId.credit_amount || 0) <= amount) return byId;
  if (itemDate) {
    const byBillDate = allByBill.find((c) => {
      const cDate = String(c.created_date || "").slice(0, 10);
      return cDate === itemDate && Number(c.credit_amount || 0) > 0;
    });
    if (byBillDate) return byBillDate;
  }
  if (allByBill.length === 1) return allByBill[0];
  return null;
}

function getEffectiveCreditForRow(income: any, credits: any[], amount: number) {
  const obj = getEffectiveCreditObj(income, credits, amount);
  if (obj) return Number(obj.credit_amount || 0);
  return Number(income.credit || 0);
}

// ✅ Sales page eke creditorRows dedupe eka ma
function getCreditorRows(allCredits: any[]) {
  const seen = new Map<string, any>();
  [...allCredits].sort((a: any, b: any) => Number(b.credit_amount || 0) - Number(a.credit_amount || 0)).forEach((r: any) => {
    if (Number(r.credit_amount || 0) <= 0) return;
    const rDate = String(r.created_date || "").slice(0, 10);
    const key = r.sales_income_id ? `id:${String(r.sales_income_id)}|${rDate}` : `bill:${String(r.bill_number || "").trim().toLowerCase()}|${rDate}`;
    if (seen.has(key)) return;
    seen.set(key, r);
  });
  return Array.from(seen.values());
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const recordId = searchParams.get("id") || searchParams.get("selected_sales_id");
    const requestedBranchId = searchParams.get("branch_id");
    const branchId = requestedBranchId || extractBranchId(request);
    const filterDate = searchParams.get("date");
    const filterName = searchParams.get("name");
    const isSummary = searchParams.get("summary") === "true";
    const isDetailed = searchParams.get("detailed") === "true";

    if (filterDate && !isValidDate(filterDate)) {
      return NextResponse.json({ success: false, error: "Invalid date format. Use YYYY-MM-DD." }, { status: 400 });
    }

    const hasPaid = await checkPaidColumn();
    const paidSelect = hasPaid ? "s.paid," : "NULL as paid,";

    if (isSummary) {
      if (isDetailed || recordId) {
        const where: string[] = [];
        const params: any[] = [];
        if (branchId) { where.push("s.branch_id =?"); params.push(branchId); }
        if (filterDate) { where.push("DATE(s.date) =?"); params.push(filterDate); }
        if (filterName) { where.push("s.name LIKE ?"); params.push(`%${filterName}%`); }
        if (recordId) { where.push("s.id =?"); params.push(recordId); }
        let q = `SELECT s.id, s.bill_number, s.name, s.amount, s.credit, ${paidSelect} s.discount, s.unit_price, s.quantity, s.date, s.branch_id, s.created_at, b.branch_name FROM sales_incomes s LEFT JOIN branch b ON s.branch_id = b.id`;
        if (where.length) q += ` WHERE ${where.join(" AND ")}`;
        q += ` ORDER BY s.date DESC, s.id DESC`;
        const [rows]: any = await db.query(q, params);
        let credits: any[] = [];
        try {
          const cWhere: string[] = [];
          const cParams: any[] = [];
          if (branchId) { cWhere.push("branch_id =?"); cParams.push(branchId); }
          if (filterDate) { cWhere.push("DATE(created_date) =?"); cParams.push(filterDate); }
          let cq = `SELECT id, bill_number, credit_amount, created_date, sales_income_id FROM sales_credits`;
          if (cWhere.length) cq += ` WHERE ${cWhere.join(" AND ")}`;
          const [cRows]: any = await db.query(cq, cParams);
          credits = cRows || [];
        } catch { credits = []; }
        let grandTotal = 0; let grandCredit = 0; let grandDiscount = 0; let grandPaid = 0;
        const data = rows.map((r: any) => {
          const { amount, paid } = normalizeRow(r);
          const credit = getEffectiveCreditForRow(r, credits, amount);
          const discount = Math.max(0, amount - paid - credit);
          grandTotal += paid + credit; grandCredit += credit; grandDiscount += discount; grandPaid += paid;
          return {
            id: String(r.id), bill_number: r.bill_number ?? null, billNumber: r.bill_number ?? null,
            name: r.name || "", amount, credit, paid, discount, balance: credit,
            unit_price: Number(r.unit_price || 0), quantity: Number(r.quantity || 0),
            date: formatDate(r.date), branch_id: String(r.branch_id),
            branch_name: r.branch_name || `Branch #${r.branch_id}`, created_at: r.created_at,
            description: r.name || `Income #${r.id}`,
          };
        });
        return NextResponse.json({ success: true, grandTotal, grandCredit, grandDiscount, grandPaid, data }, { status: 200 });
      }

      // ✅ MAIN SUMMARY - Option 1: Total = Paid + Credit, Sales page ekata 100% match
      const where: string[] = [];
      const params: any[] = [];
      if (branchId) { where.push("s.branch_id =?"); params.push(branchId); }
      if (filterDate) { where.push("DATE(s.date) =?"); params.push(filterDate); }
      if (filterName) { where.push("s.name LIKE ?"); params.push(`%${filterName}%`); }

      let incomeQuery = `SELECT s.id, s.branch_id, COALESCE(b.branch_name, CONCAT('Branch #', s.branch_id)) as branch_name, s.bill_number, s.amount, s.credit, ${paidSelect} s.discount, s.unit_price, s.quantity, s.date FROM sales_incomes s LEFT JOIN branch b ON s.branch_id = b.id`;
      if (where.length) incomeQuery += ` WHERE ${where.join(" AND ")}`;
      incomeQuery += ` ORDER BY DATE(s.date) DESC, s.id DESC`;
      const [incomeRows]: any = await db.query(incomeQuery, params);

      // ✅ Credits okkoma gannawa - filterDate thibboth created_date eken filter karanawa (Sales page eka wage)
      let allCredits: any[] = [];
      try {
        const cWhere: string[] = [];
        const cParams: any[] = [];
        if (branchId) { cWhere.push("branch_id =?"); cParams.push(branchId); }
        if (filterDate) { cWhere.push("DATE(created_date) =?"); cParams.push(filterDate); }
        let cq = `SELECT id, bill_number, credit_amount, created_date, sales_income_id, branch_id, customer_name FROM sales_credits`;
        if (cWhere.length) cq += ` WHERE ${cWhere.join(" AND ")}`;
        const [cRows]: any = await db.query(cq, cParams);
        allCredits = cRows || [];
      } catch { allCredits = []; }

      const creditorRows = getCreditorRows(allCredits);

      // Group by branch + income date
      const groups = new Map<string, any>();
      const usedCreditIds = new Set<string>();

      for (const r of incomeRows) {
        const { amount, paid } = normalizeRow(r);
        const creditObj = getEffectiveCreditObj(r, allCredits, amount);
        const credit = creditObj ? Number(creditObj.credit_amount || 0) : Number(r.credit || 0);
        if (creditObj) usedCreditIds.add(String(creditObj.id));
        const dateKey = formatDate(r.date);
        const key = `${r.branch_id}|${dateKey}`;
        if (!groups.has(key)) {
          groups.set(key, { branch_id: String(r.branch_id), branch_name: r.branch_name, date: dateKey, last_date: r.date, totalPaid: 0, totalCredit: 0, totalAmountRaw: 0, entriesCount: 0 });
        }
        const g = groups.get(key);
        g.totalPaid += paid; g.totalCredit += credit; g.totalAmountRaw += amount; g.entriesCount += 1;
      }

      
      for (const c of creditorRows) {
        if (usedCreditIds.has(String(c.id))) continue;
        if (Number(c.credit_amount || 0) <= 0) continue;
        // me credit eka income ekakata match wenawada? - bill + date check
        const cBill = String(c.bill_number || "").trim().toLowerCase();
        const cDate = formatDate(c.created_date);
        const cBranch = String(c.branch_id || branchId || "");
        if (c.sales_income_id && incomeRows.some((i: any) => String(i.id) === String(c.sales_income_id))) continue;
        if (cBill && cBill !== "-" && cBill !== "null") {
          const hasIncome = incomeRows.some((i: any) => {
            if (String(i.bill_number || "").trim().toLowerCase() !== cBill) return false;
            if (filterDate && formatDate(i.date) !== cDate) return false;
            return true;
          });
          if (hasIncome) continue; // meka udin match wela thiyenne, aaye ganna epa
        }
        if (!cBranch) continue;
        // Orphan eka credit eke created_date eken group karanawa (Sales page eka wage)
        const key = `${cBranch}|${cDate}`;
        if (!groups.has(key)) {
          const bName = incomeRows.find((r: any) => String(r.branch_id) === cBranch)?.branch_name || `Branch #${cBranch}`;
          groups.set(key, { branch_id: cBranch, branch_name: bName, date: cDate, last_date: c.created_date, totalPaid: 0, totalCredit: 0, totalAmountRaw: 0, entriesCount: 0 });
        }
        groups.get(key).totalCredit += Number(c.credit_amount || 0);
      }

      let grandTotal = 0; let grandCredit = 0; let grandDiscount = 0; let grandPaid = 0;
      const data = Array.from(groups.values()).sort((a, b) => b.date.localeCompare(a.date)).map((g: any) => {
        const totalAmount = g.totalPaid + g.totalCredit; // ✅ Option 1
        const totalDiscount = Math.max(0, g.totalAmountRaw - g.totalPaid - g.totalCredit);
        grandTotal += totalAmount; grandCredit += g.totalCredit; grandDiscount += totalDiscount; grandPaid += g.totalPaid;
        return {
          branchId: g.branch_id, branchName: g.branch_name, branch_name: g.branch_name,
          amount: totalAmount, totalAmount, total_amount: totalAmount,
          totalCredit: g.totalCredit, total_credit: g.totalCredit,
          totalPaid: g.totalPaid, total_paid: g.totalPaid,
          totalDiscount, total_discount: totalDiscount,
          entriesCount: g.entriesCount, entries_count: g.entriesCount,
          last_date: formatDate(g.last_date), date: formatDate(g.date),
        };
      });
      return NextResponse.json({ success: true, grandTotal, grandCredit, grandDiscount, grandPaid, data }, { status: 200 });
    }

    if (!branchId) return NextResponse.json({ success: false, error: "Branch ID is missing." }, { status: 400 });
    let query = `SELECT id, bill_number, name, amount, credit, ${hasPaid ? "paid," : "NULL as paid,"} discount, unit_price, quantity, date, branch_id, created_at FROM sales_incomes WHERE branch_id =?`;
    const qParams: any[] = [branchId];
    if (recordId) { query += " AND id =?"; qParams.push(recordId); }
    if (filterDate) { query += " AND DATE(date) =?"; qParams.push(filterDate); }
    if (filterName) { query += " AND name LIKE ?"; qParams.push(`%${filterName}%`); }
    query += " ORDER BY date DESC, id DESC";
    const [rows]: any = await db.query(query, qParams);
    const data = rows.map((row: any) => {
      const { amount, discount, paid, credit } = normalizeRow(row);
      return {
        id: String(row.id), bill_number: row.bill_number ?? null, billNumber: row.bill_number ?? null,
        name: row.name || "", amount, credit, paid, discount, balance: credit,
        unit_price: Number(row.unit_price || 0), quantity: Number(row.quantity || 0),
        date: formatDate(row.date), branch_id: String(row.branch_id), created_at: row.created_at,
      };
    });
    return NextResponse.json({ success: true, data }, { status: 200 });
  } catch (error) {
    console.error("Database fetch error:", error);
    return NextResponse.json({ success: false, error: "Internal Server Error." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body: SalesIncomeRequestBody = await request.json();
    const bill_number = typeof body.bill_number === "string" ? body.bill_number.trim() : "";
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const date = typeof body.date === "string" ? body.date : "";
    const branchId = body.branch_id !== undefined && body.branch_id !== null ? String(body.branch_id) : extractBranchId(request);
    if (!branchId || !name || !date) return NextResponse.json({ success: false, error: "Missing required fields: branch_id, name, date." }, { status: 400 });
    if (!isValidDate(date)) return NextResponse.json({ success: false, error: "Invalid date format. Use YYYY-MM-DD." }, { status: 400 });
    const computed = validateAndCompute(body);
    if ("error" in computed) return NextResponse.json({ success: false, error: computed.error }, { status: 400 });
    const { unit_price, quantity, amount, paid, credit, discount } = computed as any;
    const hasPaid = await checkPaidColumn();
    let insertQuery: string; let insertParams: any[];
    if (hasPaid) {
      insertQuery = `INSERT INTO sales_incomes (branch_id, bill_number, name, unit_price, quantity, amount, credit, paid, discount, date) VALUES (?,?,?,?,?,?,?,?,?,?)`;
      insertParams = [branchId, bill_number || null, name, unit_price, quantity, amount, credit, paid, discount, date];
    } else {
      insertQuery = `INSERT INTO sales_incomes (branch_id, bill_number, name, unit_price, quantity, amount, credit, discount, date) VALUES (?,?,?,?,?,?,?,?,?)`;
      insertParams = [branchId, bill_number || null, name, unit_price, quantity, amount, credit, discount, date];
    }
    const [result]: any = await db.query(insertQuery, insertParams);
    return NextResponse.json({ success: true, insertId: result.insertId, message: "Sales income added successfully." }, { status: 201 });
  } catch (error) {
    console.error("Database insert error:", error);
    return NextResponse.json({ success: false, error: "Internal Server Error." }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const body: SalesIncomeRequestBody = await request.json();
    const id = body.id ? String(body.id) : null;
    const bill_number = typeof body.bill_number === "string" ? body.bill_number.trim() : "";
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const date = typeof body.date === "string" ? body.date : "";
    const branchId = body.branch_id !== undefined && body.branch_id !== null ? String(body.branch_id) : extractBranchId(request);
    if (!id) return NextResponse.json({ success: false, error: "ID is required for update." }, { status: 400 });
    if (!name || !date) return NextResponse.json({ success: false, error: "Missing required fields: name, date." }, { status: 400 });
    if (!isValidDate(date)) return NextResponse.json({ success: false, error: "Invalid date format. Use YYYY-MM-DD." }, { status: 400 });
    const computed = validateAndCompute(body);
    if ("error" in computed) return NextResponse.json({ success: false, error: computed.error }, { status: 400 });
    const { unit_price, quantity, amount, paid, credit, discount } = computed as any;
    const hasPaid = await checkPaidColumn();
    let updateQuery: string; let updateParams: any[];
    if (hasPaid) {
      updateQuery = `UPDATE sales_incomes SET branch_id=?, bill_number=?, name=?, unit_price=?, quantity=?, amount=?, credit=?, paid=?, discount=?, date=? WHERE id=?`;
      updateParams = [branchId, bill_number || null, name, unit_price, quantity, amount, credit, paid, discount, date, id];
    } else {
      updateQuery = `UPDATE sales_incomes SET branch_id=?, bill_number=?, name=?, unit_price=?, quantity=?, amount=?, credit=?, discount=?, date=? WHERE id=?`;
      updateParams = [branchId, bill_number || null, name, unit_price, quantity, amount, credit, discount, date, id];
    }
    const [result]: any = await db.query(updateQuery, updateParams);
    if (result.affectedRows === 0) return NextResponse.json({ success: false, error: "Sales income record not found." }, { status: 404 });
    return NextResponse.json({ success: true, message: "Sales income updated successfully." }, { status: 200 });
  } catch (error) {
    console.error("Database update error:", error);
    return NextResponse.json({ success: false, error: "Internal Server Error." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    const requestedBranchId = searchParams.get("branch_id");
    const branchId = requestedBranchId || extractBranchId(request);
    if (!id) return NextResponse.json({ success: false, error: "Income ID is required." }, { status: 400 });
    let deleteQuery = `DELETE FROM sales_incomes WHERE id =?`;
    let deleteParams: any[] = [id];
    if (branchId) { deleteQuery += ` AND branch_id =?`; deleteParams.push(branchId); }
    const [result]: any = await db.query(deleteQuery, deleteParams);
    if (result.affectedRows === 0) return NextResponse.json({ success: false, error: "Sales income record not found." }, { status: 404 });
    return NextResponse.json({ success: true, message: "Sales income deleted successfully." }, { status: 200 });
  } catch (error) {
    console.error("Database delete error:", error);
    return NextResponse.json({ success: false, error: "Internal Server Error." }, { status: 500 });
  }
}