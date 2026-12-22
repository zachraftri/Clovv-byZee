import { Router } from "express";
import { pool } from "../db/pool.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.get("/", async (req, res, next) => {
  try {
    let paidOrderCount = null;
    if (req.user) {
      const [rows] = await pool.execute(
        `SELECT COUNT(*) AS count FROM orders
         WHERE user_id = ? AND remaining_amount = 0
         AND status IN ('verified', 'processing', 'shipped', 'completed')`,
        [req.user.id],
      );
      paidOrderCount = Number(rows[0].count);
    }
    const [promotions] = await pool.execute(
      `SELECT discount_value, discount_type, is_first_order_only, min_order_amount
       FROM promotions
       WHERE is_active = 1
         AND (starts_at IS NULL OR starts_at <= NOW())
         AND (ends_at IS NULL OR ends_at >= NOW())
       ORDER BY is_first_order_only DESC, discount_value DESC`,
    );
    const firstPurchase = promotions.find((promotion) =>
      Number(promotion.is_first_order_only) === 1 &&
      promotion.discount_type === "percent" &&
      (paidOrderCount === null || paidOrderCount === 0),
    );
    const multiProduct = promotions.find((promotion) =>
      Number(promotion.is_first_order_only) === 0 && promotion.discount_type === "percent",
    );
    return res.json({
      multiPercent: Number(multiProduct?.discount_value || 0),
      multiMinimum: 2,
      paidOrderCount,
      firstPurchasePercent: Number(firstPurchase?.discount_value || 0),
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
