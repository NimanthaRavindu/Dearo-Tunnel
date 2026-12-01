import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

const SELECT_FIELDS = `
  id, branch_id, bill_number, sales_income_id, product_name, customer_name, contact_number,
  DATE_FORMAT(promise_date, '%Y-%m-%d') as promise_date,
  vehicle_number, credit_amount, total_amount, paid_amount,
  DATE_FORMAT(created_date, '%Y-%m-%d') as created_date, created_at
`;

// ✅ sales_incomes.credit eka sales_credits eken sync karanawa
// Credit = SUM(credit_amount), Discount = Amount - Paid - Credit
async function syncIncomeCredit(sales_income_id: any) {
  if (!sales_income_id) return;
  const [sumRows]: any = await db.query(
    `SELECT COALESCE(SUM(credit_amount),0) as total_credit FROM sales_credits WHERE sales_income_id = ?`,
    [Number(sales_income_id)]
  );
  const totalCredit = Number(sumRows?.[0]?.total_credit || 0);
  await db.query(
    `UPDATE sales_incomes SET credit = ?, discount = GREATEST(0, amount - paid - ?) WHERE id = ?`,
    [totalCredit, totalCredit, Number(sales_income_id)]
  );
}

// ✅ Credit eka Amount - Paid ta wada wadi wenna ba
async function validateCredit(sales_income_id: any, newCredit: number, excludeId?: string) {
  if (!sales_income_id) return null;
  const [rows]: any = await db.query(`SELECT id, amount, paid, credit FROM sales_incomes WHERE id = ?`, [Number(sales_income_id)]);
  const income = rows?.[0];
  if (!income) return "Sales income not found.";
  const amount = Number(income.amount || 0);
  const paid = Number(income.paid || 0);
  const [sumRows]: any = await db.query(
    `SELECT COALESCE(SUM(credit_amount),0) as total FROM sales_credits WHERE sales_income_id = ? ${excludeId ? `AND id != ?` : ``}`,
    excludeId ? [Number(sales_income_id), excludeId] : [Number(sales_income_id)]
  );
  const existingCredit = Number(sumRows?.[0]?.total || 0);
  const maxAllowed = Math.max(0, amount - paid - existingCredit);
  if (newCredit > maxAllowed) {
    return `Credit (${newCredit}) cannot be greater than Amount (${amount}) - Paid (${paid}) - Existing Credit (${existingCredit}) = ${maxAllowed}.`;
  }
  return null;
}

export async function GET(req: NextRequest) {
  try {
    const branch_id = req.nextUrl.searchParams.get("branch_id");
    const filterDate = req.nextUrl.searchParams.get("date");
    const sales_income_id = req.nextUrl.searchParams.get("sales_income_id");
    if (!branch_id) return NextResponse.json({ success: false, error: "branch_id required" }, { status: 400 });
    let q = `SELECT ${SELECT_FIELDS} FROM sales_credits WHERE branch_id = ?`;
    const params: any[] = [branch_id];
    if (filterDate) { q += ` AND DATE(created_date) = ?`; params.push(filterDate); }
    if (sales_income_id) { q += ` AND sales_income_id = ?`; params.push(sales_income_id); }
    q += ` ORDER BY created_date DESC, created_at DESC`;
    const result: any = await db.query(q, params);
    const rows = Array.isArray(result) ? result[0] : (result?.rows ?? result ?? []);
    return NextResponse.json({ success: true, data: rows });
  } catch (e: any) {
    console.error("GET sales-credits error:", e);
    return NextResponse.json({ success: false, error: e.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { branch_id, bill_number, sales_income_id, product_name, customer_name, contact_number, promise_date, vehicle_number, credit_amount, total_amount, paid_amount, created_date } = body;
    if (!branch_id || !customer_name || !contact_number || !promise_date || !vehicle_number) {
      return NextResponse.json({ success: false, error: "Missing required credit fields" }, { status: 400 });
    }
    if (!credit_amount || Number(credit_amount) <= 0) {
      return NextResponse.json({ success: false, error: "Credit Amount is required and must be > 0" }, { status: 400 });
    }
    // ✅ Credit validation - Paid + Credit > Amount wenna ba
    const err = await validateCredit(sales_income_id, Number(credit_amount));
    if (err) return NextResponse.json({ success: false, error: err }, { status: 400 });

    const id = `CR-${Date.now()}`;
    const finalCreatedDate = created_date || new Date().toISOString().split("T")[0];
    await db.query(
      `INSERT INTO sales_credits (id, branch_id, bill_number, sales_income_id, product_name, customer_name, contact_number, promise_date, vehicle_number, credit_amount, total_amount, paid_amount, created_date) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [id, branch_id, bill_number || null, sales_income_id ? Number(sales_income_id) : null, product_name || null, customer_name, contact_number, promise_date, vehicle_number.toUpperCase(), Number(credit_amount), Number(total_amount || 0), Number(paid_amount || 0), finalCreatedDate]
    );
    // ✅ sales_incomes.credit eka auto sync
    await syncIncomeCredit(sales_income_id);

    const inserted: any = await db.query(`SELECT ${SELECT_FIELDS} FROM sales_credits WHERE id = ?`, [id]);
    const rows = Array.isArray(inserted) ? inserted[0] : (inserted?.rows ?? inserted ?? []);
    return NextResponse.json({ success: true, data: rows[0] });
  } catch (e: any) {
    console.error("POST sales-credits error:", e);
    return NextResponse.json({ success: false, error: e.message }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, branch_id, bill_number, sales_income_id, product_name, customer_name, contact_number, promise_date, vehicle_number, credit_amount, total_amount, paid_amount, created_date } = body;
    if (!id) return NextResponse.json({ success: false, error: "id required" }, { status: 400 });
    const existing: any = await db.query(`SELECT * FROM sales_credits WHERE id = ?`, [id]);
    const existingRows = Array.isArray(existing) ? existing[0] : (existing?.rows ?? existing ?? []);
    const old = existingRows?.[0];
    if (!old) return NextResponse.json({ success: false, error: "Credit record not found" }, { status: 404 });
    const finalCustomerName = customer_name?.trim() ? customer_name.trim() : old.customer_name;
    const finalContact = contact_number?.trim() ? contact_number.trim() : old.contact_number;
    const finalVehicle = vehicle_number?.trim() ? vehicle_number.trim().toUpperCase() : old.vehicle_number;
    const finalPromiseDate = promise_date || old.promise_date;
    const finalBill = bill_number !== undefined ? (bill_number || null) : old.bill_number;
    const finalIncomeId = sales_income_id !== undefined ? (sales_income_id ? Number(sales_income_id) : null) : (old.sales_income_id ?? null);
    const finalProduct = product_name !== undefined ? (product_name || null) : old.product_name;
    const finalCredit = credit_amount !== undefined ? Number(credit_amount) : Number(old.credit_amount || 0);
    const finalTotal = total_amount !== undefined ? Number(total_amount) : Number(old.total_amount || 0);
    const finalPaid = paid_amount !== undefined ? Number(paid_amount) : Number(old.paid_amount || 0);
    const finalCreated = created_date || old.created_date;

    // ✅ Edit karaddith validation - me record eka ain karala balanawa
    const err = await validateCredit(finalIncomeId, finalCredit, id);
    if (err) return NextResponse.json({ success: false, error: err }, { status: 400 });

    const oldIncomeId = old.sales_income_id;
    await db.query(
      `UPDATE sales_credits SET bill_number = ?, sales_income_id = ?, product_name = ?, customer_name = ?, contact_number = ?, promise_date = ?, vehicle_number = ?, credit_amount = ?, total_amount = ?, paid_amount = ?, created_date = ? WHERE id = ?`,
      [finalBill, finalIncomeId, finalProduct, finalCustomerName, finalContact, finalPromiseDate, finalVehicle, finalCredit, finalTotal, finalPaid, finalCreated, id]
    );
    // ✅ Parana income ekath aluth income ekath dekema sync
    await syncIncomeCredit(oldIncomeId);
    await syncIncomeCredit(finalIncomeId);

    const updated: any = await db.query(`SELECT ${SELECT_FIELDS} FROM sales_credits WHERE id = ?`, [id]);
    const rows = Array.isArray(updated) ? updated[0] : (updated?.rows ?? updated ?? []);
    return NextResponse.json({ success: true, data: rows[0] });
  } catch (e: any) {
    console.error("PUT sales-credits error:", e);
    return NextResponse.json({ success: false, error: e.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ success: false, error: "id required" }, { status: 400 });
    // ✅ Delete karanna kalin income id eka gannawa - passe sync karanna
    const existing: any = await db.query(`SELECT sales_income_id FROM sales_credits WHERE id = ?`, [id]);
    const existingRows = Array.isArray(existing) ? existing[0] : (existing?.rows ?? existing ?? []);
    const incomeId = existingRows?.[0]?.sales_income_id;
    await db.query(`DELETE FROM sales_credits WHERE id = ?`, [id]);
    await syncIncomeCredit(incomeId);
    return NextResponse.json({ success: true });
  } catch (e: any) {
    return NextResponse.json({ success: false, error: e.message }, { status: 500 });
  }
}