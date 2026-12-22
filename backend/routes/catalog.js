import { Router } from "express";
import { pool } from "../db/pool.js";

const router = Router();

router.get("/", async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT p.id AS product_id, p.slug AS sku, p.name, p.description,
              p.is_available,
              c.name AS category, c.slug AS category_slug,
              pp.id AS package_id, pp.name AS package_name, pp.sale_price AS package_price,
              pp.is_available AS package_available
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN product_packages pp ON pp.product_id = p.id
       WHERE p.is_available = 1
       ORDER BY p.name, pp.id`,
    );
    const products = new Map();
    for (const row of rows) {
      let product = products.get(String(row.product_id));
      if (!product) {
        product = {
          id: row.sku,
          name: row.name,
          category: row.category,
          categorySlug: row.category_slug,
          description: row.description || "",
          basePrice: Number(row.package_price || 0),
          available: Number(row.is_available) === 1,
          packages: [],
        };
        products.set(String(row.product_id), product);
      }
      if (row.package_id !== null) {
        product.packages.push({
          id: String(row.package_id),
          name: row.package_name,
          price: Number(row.package_price),
          dpAmount: ["design", "video"].includes(row.category_slug)
            ? Math.round(Number(row.package_price) / 2)
            : 0,
          available: Number(row.package_available) === 1,
        });
      }
    }
    const [categories] = await pool.execute(
      "SELECT id, name, slug FROM categories ORDER BY name",
    );
    return res.json({ categories, products: [...products.values()] });
  } catch (error) {
    return next(error);
  }
});

export default router;
