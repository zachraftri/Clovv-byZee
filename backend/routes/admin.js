import { randomUUID } from "node:crypto";
import { Router } from "express";
import { pool } from "../db/pool.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { verifyPayment } from "../services/orderService.js";
import { nonNegativeInteger, parseDateQuery, positiveInteger, requiredString, signedInteger } from "../utils/validation.js";

const router = Router();
router.use(requireAuth, requireRole("admin"));

router.get("/payments", async (req, res, next) => {
  try {
    const status = typeof req.query.status === "string" ? req.query.status : "pending_verification";
    const validStatuses = new Set(["pending_verification", "verified", "rejected"]);
    if (!validStatuses.has(status)) return res.status(422).json({ message: "Status pembayaran tidak valid." });
    const databaseStatus = status === "pending_verification" ? "pending" : status;
    const [rows] = await pool.execute(
      `SELECT p.payment_ref, p.order_id, o.order_number, o.customer_name,
              p.payment_type, p.amount, p.proof_reference, p.status, p.created_at
       FROM payments p
       INNER JOIN orders o ON o.id = p.order_id
       WHERE p.status = ? ORDER BY p.created_at ASC`,
      [databaseStatus],
    );
    return res.json(rows.map((row) => ({
      paymentRef: row.payment_ref,
      orderId: row.order_number,
      customerName: row.customer_name,
      paymentType: row.payment_type,
      amount: nonNegativeInteger(row.amount),
      proofReference: row.proof_reference || undefined,
      status: row.status === "pending" ? "pending_verification" : row.status,
      createdAt: row.created_at,
    })));
  } catch (error) {
    return next(error);
  }
});

router.get("/transactions", async (req, res, next) => {
  try {
    const from = parseDateQuery(req.query.from, "from");
    const to = parseDateQuery(req.query.to, "to");
    if (from && to && from > to) {
      return res.status(422).json({ message: "Rentang tanggal tidak valid.", errors: { to: ["Tanggal akhir harus sama atau setelah tanggal awal."] } });
    }
    const [rows] = await pool.execute(
      `SELECT p.payment_ref, o.order_number, o.customer_name,
              p.payment_type, p.amount, p.proof_reference, p.admin_note, p.status,
              p.created_at, p.verified_at
       FROM payments p
       INNER JOIN orders o ON o.id = p.order_id
       WHERE (
         (? IS NULL OR DATE(p.created_at) >= ?)
         AND (? IS NULL OR DATE(p.created_at) <= ?)
       ) OR (
         p.verified_at IS NOT NULL
         AND (? IS NULL OR DATE(p.verified_at) >= ?)
         AND (? IS NULL OR DATE(p.verified_at) <= ?)
       )
       ORDER BY COALESCE(p.verified_at, p.created_at) DESC, p.id DESC`,
      [from, from, to, to, from, from, to, to],
    );
    return res.json(rows.map((row) => ({
      ref: row.payment_ref,
      orderId: row.order_number,
      customerName: row.customer_name,
      type: row.payment_type,
      amount: nonNegativeInteger(row.amount),
      status: row.status,
      proofReference: row.proof_reference || undefined,
      adminNote: row.admin_note || undefined,
      createdAt: row.created_at,
      verifiedAt: row.verified_at || null,
    })));
  } catch (error) {
    return next(error);
  }
});

router.patch("/payments/:paymentRef/verify", async (req, res, next) => {
  try {
    const result = await verifyPayment(req.params.paymentRef, req.user.id, req.body?.approve, req.body?.note);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

router.get("/finance/expenses", async (req, res, next) => {
  try {
    const from = parseDateQuery(req.query.from, "from");
    const to = parseDateQuery(req.query.to, "to");
    if (from && to && from > to) {
      return res.status(422).json({ message: "Rentang tanggal tidak valid." });
    }
    const [rows] = await pool.execute(
      `SELECT id, description, amount, expense_date, category, entry_type
       FROM manual_expenses
       WHERE (? IS NULL OR expense_date >= ?)
         AND (? IS NULL OR expense_date <= ?)
       ORDER BY expense_date DESC, created_at DESC`,
      [from, from, to, to],
    );
    return res.json(rows.map((row) => ({
      id: row.id,
      description: row.description,
      amount: nonNegativeInteger(row.amount),
      date: typeof row.expense_date === "string" ? row.expense_date : row.expense_date.toISOString().slice(0, 10),
      category: row.category,
      type: row.entry_type === "cash_adjustment" ? "income" : "expense",
    })));
  } catch (error) {
    return next(error);
  }
});

router.post("/finance/expenses", async (req, res, next) => {
  try {
    const description = requiredString(req.body?.description, "description", { max: 160 });
    const amount = positiveInteger(req.body?.amount, "amount");
    const date = parseDateQuery(req.body?.date, "date");
    if (!date) return res.status(422).json({ message: "Tanggal catatan wajib diisi." });
    const category = requiredString(req.body?.category, "category", { max: 60 });
    const type = requiredString(req.body?.type, "type", { max: 10 });
    if (!["income", "expense"].includes(type)) return res.status(422).json({ message: "Jenis catatan harus pemasukan atau pengeluaran." });
    const entryType = type === "income" ? "cash_adjustment" : "expense";
    const id = randomUUID();
    await pool.execute(
      `INSERT INTO manual_expenses (id, description, amount, entry_type, expense_date, category, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, description, amount, entryType, date, category, String(req.user.id)],
    );
    return res.status(201).json({ id, description, amount, date, category, type });
  } catch (error) {
    return next(error);
  }
});

router.patch("/finance/expenses/:id", async (req, res, next) => {
  try {
    const id = requiredString(req.params.id, "id", { max: 36 });
    const description = requiredString(req.body?.description, "description", { max: 160 });
    const amount = positiveInteger(req.body?.amount, "amount");
    const date = parseDateQuery(req.body?.date, "date");
    if (!date) return res.status(422).json({ message: "Tanggal catatan wajib diisi." });
    const category = requiredString(req.body?.category, "category", { max: 60 });
    const type = requiredString(req.body?.type, "type", { max: 10 });
    if (!["income", "expense"].includes(type)) return res.status(422).json({ message: "Jenis catatan harus pemasukan atau pengeluaran." });
    const entryType = type === "income" ? "cash_adjustment" : "expense";
    const [result] = await pool.execute(
      `UPDATE manual_expenses SET description = ?, amount = ?, entry_type = ?, expense_date = ?, category = ?
       WHERE id = ?`,
      [description, amount, entryType, date, category, id],
    );
    if (!result.affectedRows) return res.status(404).json({ message: "Catatan keuangan tidak ditemukan." });
    return res.json({ id, description, amount, date, category, type });
  } catch (error) {
    return next(error);
  }
});

router.delete("/finance/expenses/:id", async (req, res, next) => {
  try {
    const id = requiredString(req.params.id, "id", { max: 36 });
    const [result] = await pool.execute("DELETE FROM manual_expenses WHERE id = ?", [id]);
    if (!result.affectedRows) return res.status(404).json({ message: "Catatan keuangan tidak ditemukan." });
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});

router.get("/finance/summary", async (req, res, next) => {
  try {
    const from = parseDateQuery(req.query.from, "from");
    const to = parseDateQuery(req.query.to, "to");
    if (from && to && from > to) {
      return res.status(422).json({ message: "Rentang tanggal tidak valid.", errors: { to: ["Tanggal akhir harus sama atau setelah tanggal awal."] } });
    }
    const [paymentRows] = await pool.execute(
      `SELECT
         COALESCE(SUM(CASE WHEN payment_type <> 'refund' THEN amount ELSE 0 END), 0) AS revenue,
         COALESCE(SUM(CASE WHEN payment_type = 'refund' THEN amount ELSE 0 END), 0) AS refunds
       FROM payments
       WHERE status = 'verified' AND verified_at IS NOT NULL
         AND (? IS NULL OR DATE(verified_at) >= ?)
         AND (? IS NULL OR DATE(verified_at) <= ?)`,
      [from, from, to, to],
    );
    const [entryRows] = await pool.execute(
      `SELECT
         COALESCE(SUM(CASE WHEN entry_type = 'expense' THEN amount ELSE 0 END), 0) AS expenses,
         COALESCE(SUM(CASE WHEN entry_type = 'cash_adjustment' THEN amount ELSE 0 END), 0) AS cash_adjustments
       FROM financial_entries
       WHERE (? IS NULL OR entry_date >= ?)
         AND (? IS NULL OR entry_date <= ?)`,
      [from, from, to, to],
    );
    const [manualEntryRows] = await pool.execute(
      `SELECT
         COALESCE(SUM(CASE WHEN entry_type = 'expense' THEN amount ELSE 0 END), 0) AS expenses,
         COALESCE(SUM(CASE WHEN entry_type = 'cash_adjustment' THEN amount ELSE 0 END), 0) AS cash_adjustments
       FROM manual_expenses
       WHERE (? IS NULL OR expense_date >= ?)
         AND (? IS NULL OR expense_date <= ?)`,
      [from, from, to, to],
    );
    const revenue = nonNegativeInteger(paymentRows[0].revenue);
    const refunds = nonNegativeInteger(paymentRows[0].refunds);
    const expenses = nonNegativeInteger(entryRows[0].expenses) + nonNegativeInteger(manualEntryRows[0].expenses);
    const cashAdjustments = signedInteger(entryRows[0].cash_adjustments) + signedInteger(manualEntryRows[0].cash_adjustments);
    return res.json({
      from,
      to,
      revenue,
      refunds,
      expenses,
      cashAdjustments,
      net: revenue - refunds - expenses + cashAdjustments,
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
