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

// ✅ Discount eka DB eke thiyena eka ganna epa - aaye hadanawa
// Amount = Unit x Qty, Discount = Amount - Paid - Credit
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

// ✅ Validation + Discount calculation - POST / PUT dekema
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
  // ✅ Paid + Credit > Amount wenna ba - id 178, 196 wuna waradda
  if (paid + credit > amount) return { error: `Paid (${paid}) + Credit (${credit}) = ${paid + credit} cannot be greater than Amount (${amount}).` };
  // ✅ Discount eka user gen ganna epa - API eke ma hadanawa
  const discount = Math.max(0, amount - paid - credit);
  return { unit_price, quantity, amount, paid, credit, discount };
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
        let grandTotal = 0; let grandCredit = 0; let grandDiscount = 0; let grandPaid = 0;
        const data = rows.map((r: any) => {
          const { amount, discount, paid, credit } = normalizeRow(r);
          // ✅ grandTotal = Paid + Credit - Amount eken newei
          grandTotal += paid + credit; grandCredit += credit; grandDiscount += discount; grandPaid += paid;
          return {
            id: String(r.id),
            bill_number: r.bill_number ?? null,
            billNumber: r.bill_number ?? null,
            name: r.name || "", amount, credit, paid, discount, balance: credit,
            unit_price: Number(r.unit_price || 0), quantity: Number(r.quantity || 0),
            date: formatDate(r.date), branch_id: String(r.branch_id),
            branch_name: r.branch_name || `Branch #${r.branch_id}`, created_at: r.created_at,
            description: r.name || `Income #${r.id}`,
          };
        });
        return NextResponse.json({ success: true, grandTotal, grandCredit, grandDiscount, grandPaid, data }, { status: 200 });
      }
      const where: string[] = [];
      const params: any[] = [];
      if (branchId) { where.push("s.branch_id =?"); params.push(branchId); }
      if (filterDate) { where.push("DATE(s.date) =?"); params.push(filterDate); }
      if (filterName) { where.push("s.name LIKE ?"); params.push(`%${filterName}%`); }
      const paidSum = hasPaid ? "SUM(s.paid) as total_paid," : "SUM(s.credit) as total_paid,";
      let summaryQuery = `SELECT s.branch_id, COALESCE(b.branch_name, CONCAT('Branch #', s.branch_id)) as branch_name, DATE(s.date) as date, SUM(s.amount) as total_amount, SUM(s.credit) as total_credit, ${paidSum} SUM(s.discount) as total_discount, COUNT(s.id) as entries_count, MAX(s.date) as last_date FROM sales_incomes s LEFT JOIN branch b ON s.branch_id = b.id`;
      if (where.length) summaryQuery += ` WHERE ${where.join(" AND ")}`;
      summaryQuery += ` GROUP BY s.branch_id, b.branch_name, DATE(s.date) ORDER BY DATE(s.date) DESC, total_amount DESC`;
      const [rows]: any = await db.query(summaryQuery, params);
      let grandTotal = 0; let grandCredit = 0; let grandDiscount = 0; let grandPaid = 0;
      const data = rows.map((row: any) => {
        const totalAmountRaw = Number(row.total_amount || 0);
        const totalPaid = Number(row.total_paid || 0);
        const totalCredit = Number(row.total_credit || 0);
        // ✅ Summary eke Total Amount = Paid + Credit
        const totalAmount = totalPaid + totalCredit;
        const totalDiscount = Math.max(0, totalAmountRaw - totalPaid - totalCredit);
        grandTotal += totalAmount; grandCredit += totalCredit; grandDiscount += totalDiscount; grandPaid += totalPaid;
        return {
          branchId: String(row.branch_id), branchName: row.branch_name, branch_name: row.branch_name,
          amount: totalAmount, totalAmount, total_amount: totalAmount,
          totalCredit, total_credit: totalCredit, totalPaid, total_paid: totalPaid,
          totalDiscount, total_discount: totalDiscount,
          entriesCount: Number(row.entries_count || 0), entries_count: Number(row.entries_count || 0),
          last_date: formatDate(row.last_date), date: formatDate(row.date || row.last_date),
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