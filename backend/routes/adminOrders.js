import { Router } from "express";
import { pool } from "../db/pool.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { nonNegativeInteger } from "../utils/validation.js";
import { changeOrderStatus } from "../services/orderService.js";

const router = Router();
router.use(requireAuth, requireRole("admin"));

router.get("/customers", async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT u.id, u.name,
              COUNT(DISTINCT o.id) AS order_count,
              COALESCE(SUM(CASE WHEN p.status = 'verified' THEN p.amount ELSE 0 END), 0) AS total_spent
       FROM users u
       LEFT JOIN orders o ON o.user_id = u.id
       LEFT JOIN payments p ON p.order_id = o.id
       WHERE u.role = 'customer'
       GROUP BY u.id, u.name
       ORDER BY u.name ASC, u.id ASC`,
    );
    return res.json(rows.map((row) => ({
      id: String(row.id),
      name: row.name,
      orderCount: Number(row.order_count),
      totalSpent: nonNegativeInteger(row.total_spent),
    })));
  } catch (error) {
    return next(error);
  }
});

function groupBy(rows, build) {
  const result = new Map();
  for (const row of rows) {
    const key = String(row.order_id);
    if (!result.has(key)) result.set(key, []);
    result.get(key).push(build(row));
  }
  return result;
}

// Daftar pesanan asli dari database, lengkap dengan barang yang dibeli dan bukti pembayarannya.
router.get("/orders", async (req, res, next) => {
  try {
    const [orderRows] = await pool.execute(
      `SELECT o.id, o.order_number, o.user_id, o.customer_name, o.customer_whatsapp, o.status,
              o.subtotal, o.discount_amount, o.total_amount, o.paid_amount,
              o.remaining_amount, o.dp_required, o.created_at
       FROM orders o
       ORDER BY o.created_at DESC, o.id DESC
       LIMIT 200`,
    );
    if (!orderRows.length) return res.json([]);

    const ids = orderRows.map((row) => row.id);
    const marks = ids.map(() => "?").join(",");
    const [itemRows] = await pool.execute(
      `SELECT oi.order_id, p.slug AS product_id, c.name AS category, c.slug AS category_slug,
              oi.product_name_snapshot, oi.package_name_snapshot, oi.unit_price_snapshot,
              oi.unit_cost_snapshot, oi.discount_snapshot, oi.quantity, oi.line_total
       FROM order_items oi
       LEFT JOIN products p ON p.id = oi.product_id
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE oi.order_id IN (${marks}) ORDER BY oi.id`,
      ids,
    );
    const [paymentRows] = await pool.execute(
      `SELECT order_id, payment_ref, payment_type, amount, status, proof_reference,
              admin_note, created_at, verified_at
       FROM payments WHERE order_id IN (${marks}) ORDER BY id`,
      ids,
    );
    const [historyRows] = await pool.execute(
      `SELECT order_id, old_status, new_status, note, created_at
       FROM order_status_history WHERE order_id IN (${marks}) ORDER BY id`,
      ids,
    );

    const items = groupBy(itemRows, (row) => ({
      productId: row.product_id || "",
      category: row.category || "",
      categorySlug: row.category_slug || "",
      name: row.product_name_snapshot,
      package: row.package_name_snapshot || "",
      quantity: Number(row.quantity),
      unitPrice: nonNegativeInteger(row.unit_price_snapshot),
      unitCost: nonNegativeInteger(row.unit_cost_snapshot),
      discount: nonNegativeInteger(row.discount_snapshot),
      total: nonNegativeInteger(row.line_total),
    }));
    const payments = groupBy(paymentRows, (row) => ({
      ref: row.payment_ref,
      type: row.payment_type,
      amount: nonNegativeInteger(row.amount),
      status: row.status,
      proofReference: row.proof_reference || undefined,
      adminNote: row.admin_note || undefined,
      createdAt: row.created_at,
      verifiedAt: row.verified_at || null,
    }));
    const history = groupBy(historyRows, (row) => ({
      oldStatus: row.old_status || null,
      newStatus: row.new_status,
      note: row.note || "",
      createdAt: row.created_at,
    }));

    return res.json(orderRows.map((row) => ({
      id: row.order_number,
      customerId: String(row.user_id),
      customerName: row.customer_name,
      whatsapp: row.customer_whatsapp || "",
      status: row.status,
      subtotal: nonNegativeInteger(row.subtotal),
      discount: nonNegativeInteger(row.discount_amount),
      total: nonNegativeInteger(row.total_amount),
      paid: nonNegativeInteger(row.paid_amount),
      remaining: nonNegativeInteger(row.remaining_amount),
      due: nonNegativeInteger(row.dp_required),
      createdAt: row.created_at,
      items: items.get(String(row.id)) || [],
      payments: payments.get(String(row.id)) || [],
      history: history.get(String(row.id)) || [],
    })));
  } catch (error) {
    return next(error);
  }
});

router.patch("/orders/:orderNumber/status", async (req, res, next) => {
  try {
    return res.json(await changeOrderStatus(req.params.orderNumber, req.user.id, req.body?.status));
  } catch (error) {
    return next(error);
  }
});

export default router;

