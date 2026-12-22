import { Router } from "express";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { readCart, replaceCart } from "../services/cartService.js";

const router = Router();
router.use(requireAuth, requireRole("customer"));

router.get("/", async (req, res, next) => {
  try {
    return res.json(await readCart(req.user.id));
  } catch (error) {
    return next(error);
  }
});

router.put("/", async (req, res, next) => {
  try {
    await replaceCart(req.user.id, req.body?.items);
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
});

export default router;
