import { Router } from "express";
import authRoutes from "./auth.js";
import cartRoutes from "./cart.js";
import catalogRoutes from "./catalog.js";
import orderRoutes from "./orders.js";
import promotionRoutes from "./promotions.js";
import adminRoutes from "./admin.js";
import adminOrderRoutes from "./adminOrders.js";

const router = Router();
router.use("/auth", authRoutes);
router.use("/catalog", catalogRoutes);
router.use("/promotions", promotionRoutes);
router.use("/cart", cartRoutes);
router.use("/orders", orderRoutes);
router.use("/admin", adminRoutes);
router.use("/admin", adminOrderRoutes);

export default router;