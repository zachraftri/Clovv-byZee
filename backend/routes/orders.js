import { Router } from "express";
import { requireAuth, requireOwnership, requireRole } from "../middleware/auth.js";
import { createOrder, listOrders, orderOwner, readOrder, submitPayment } from "../services/orderService.js";
import { pool } from "../db/pool.js";

const router = Router();
router.use(requireAuth, requireRole("customer"));

router.get("/", async (req, res, next) => {
  try {
    return res.json(await listOrders(req.user.id));
  } catch (error) {
    return next(error);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const order = await createOrder(req.user.id, req.body);
    return res.status(201).json(order);
  } catch (error) {
    return next(error);
  }
});

router.get(
  "/:orderNumber",
  requireOwnership((req) => orderOwner(req.params.orderNumber)),
  async (req, res, next) => {
    try {
      return res.json(await readOrder(pool, req.params.orderNumber, req.user.id));
    } catch (error) {
      return next(error);
    }
  },
);

router.post(
  "/:orderNumber/payments",
  requireOwnership((req) => orderOwner(req.params.orderNumber)),
  async (req, res, next) => {
    try {
      const payment = await submitPayment(req.params.orderNumber, req.user.id, req.body);
      return res.status(201).json({ payment });
    } catch (error) {
      return next(error);
    }
  },
);

export default router;
