import { pool, withTransaction } from "../db/pool.js";
import { latestAuditPayload, writeAuditLog } from "./auditLog.js";
import { HttpError } from "../utils/httpError.js";
import { objectValue, positiveInteger, requiredString } from "../utils/validation.js";
import { resolvePackageSelection, unitPriceForCart } from "./pricing.js";

function slotKey(productId, packageName) {
  return `${productId}:${packageName || ""}`;
}

async function getOrCreateCart(executor, userId) {
  await executor.execute("INSERT IGNORE INTO carts (user_id) VALUES (?)", [userId]);
  const [rows] = await executor.execute("SELECT id FROM carts WHERE user_id = ? LIMIT 1", [userId]);
  return rows[0].id;
}

async function cartRows(executor, cartId) {
  const [rows] = await executor.execute(
    `SELECT ci.id AS cart_item_id, ci.package_id, ci.variant_key, ci.quantity, ci.reserved_order_id,
            p.slug AS product_id_text, p.name AS product_name, p.is_available,
            c.slug AS category_slug, pp.name AS package_name,
            pp.sale_price AS package_price, pp.cost_price, pp.is_available AS package_available
     FROM cart_items ci
     INNER JOIN product_packages pp ON pp.id = ci.package_id
     INNER JOIN products p ON p.id = pp.product_id
     LEFT JOIN categories c ON c.id = p.category_id
     WHERE ci.cart_id = ? ORDER BY ci.id`,
    [cartId],
  );
  return rows;
}

export async function readCart(userId) {
  const cartId = await getOrCreateCart(pool, userId);
  const rows = await cartRows(pool, cartId);
  const snapshot = await latestAuditPayload(pool, "cart.sync", "cart", cartId);
  const metadata = new Map((snapshot.items || []).map((item) => [slotKey(item.productId, item.packageName), item]));
  return rows.map((row) => {
    const item = metadata.get(slotKey(row.product_id_text, row.variant_key || row.package_name)) || {};
    return {
      id: item.id || String(row.cart_item_id),
      productId: row.product_id_text,
      name: row.product_name,
      package: item.packageName || row.package_name || "",
      price: unitPriceForCart({
        productId: row.product_id_text,
        categorySlug: row.category_slug,
        basePriceValue: row.package_price,
        costPriceValue: row.cost_price,
        packageName: item.packageName || row.package_name || "",
        options: item.options,
      }),
      quantity: Number(row.quantity),
      rush: Boolean(item.rush),
      paymentType: ["design", "video"].includes(row.category_slug) ? "DP" : "LUNAS",
      details: item.details,
      options: item.options,
      reserved: row.reserved_order_id !== null,
    };
  });
}

export async function replaceCart(userId, input) {
  if (!Array.isArray(input)) throw new HttpError(422, "Data tidak valid.", { items: ["items harus berupa array."] });
  if (input.length > 50) throw new HttpError(422, "Data tidak valid.", { items: ["Keranjang maksimal 50 baris."] });
  const items = input.map((raw, index) => {
    const item = objectValue(raw, `items.${index}`);
    if (!item) throw new HttpError(422, "Data tidak valid.", { [`items.${index}`]: ["Item harus berupa objek."] });
    const productId = requiredString(item?.productId, `items.${index}.productId`, { max: 60 });
    const packageName = requiredString(item.package, `items.${index}.package`, { max: 120 });
    const quantity = positiveInteger(item.quantity, `items.${index}.quantity`, 99);
    const id = typeof item.id === "string" ? item.id.slice(0, 100) : "";
    const details = typeof item.details === "string" ? item.details.slice(0, 2000) : undefined;
    const options = objectValue(item.options, `items.${index}.options`);
    const packageSelection = resolvePackageSelection(productId, packageName, options || {});
    return {
      id,
      productId,
      packageName,
      basePackageName: packageSelection.name,
      quantity,
      details,
      options,
      rush: Boolean(item.rush),
    };
  });
  const seen = new Set();
  for (const item of items) {
    const key = slotKey(item.productId, item.packageName);
    if (seen.has(key)) {
      throw new HttpError(422, "Skema keranjang hanya mendukung satu baris per produk dan paket.", {
        items: ["Gabungkan jumlah produk dengan paket yang sama."],
      });
    }
    seen.add(key);
  }

  return withTransaction(async (connection) => {
    const cartId = await getOrCreateCart(connection, userId);
    await connection.execute("SELECT id FROM carts WHERE id = ? FOR UPDATE", [cartId]);
    const previousSnapshot = await latestAuditPayload(connection, "cart.sync", "cart", cartId);
    const previousMetadata = new Map((previousSnapshot.items || []).map((item) => [slotKey(item.productId, item.packageName), item]));
    await connection.execute("DELETE FROM cart_items WHERE cart_id = ? AND reserved_order_id IS NULL", [cartId]);

    for (const item of items) {
      const [products] = await connection.execute(
        "SELECT id, is_available FROM products WHERE slug = ? LIMIT 1",
        [item.productId],
      );
      if (!products.length || Number(products[0].is_available) !== 1) {
        throw new HttpError(422, "Produk tidak tersedia.", { items: [`Produk ${item.productId} tidak tersedia.`] });
      }
      const [packages] = await connection.execute(
        `SELECT id FROM product_packages
         WHERE product_id = ? AND name = ? AND is_available = 1 LIMIT 1`,
        [products[0].id, item.basePackageName],
      );
      if (!packages.length) throw new HttpError(422, "Paket produk tidak tersedia.");
      const packageId = packages[0].id;
      const [reservedRows] = await connection.execute(
        `SELECT ci.id FROM cart_items ci
         INNER JOIN product_packages pp ON pp.id = ci.package_id
         WHERE ci.cart_id = ? AND pp.product_id = ? AND pp.id = ? AND ci.variant_key = ?
           AND ci.reserved_order_id IS NOT NULL
         LIMIT 1 FOR UPDATE`,
        [cartId, products[0].id, packageId, item.packageName],
      );
      if (!reservedRows.length) {
        await connection.execute(
          `INSERT INTO cart_items (cart_id, package_id, variant_key, quantity)
           VALUES (?, ?, ?, ?)`,
          [cartId, packageId, item.packageName, item.quantity],
        );
      }
    }

    const rows = await cartRows(connection, cartId);
    const metadataItems = rows.map((row) => {
      const key = slotKey(row.product_id_text, row.variant_key || row.package_name || "");
      const previous = previousMetadata.get(key);
      const submitted = row.reserved_order_id !== null ? previous : items.find((item) =>
        item.productId === row.product_id_text && item.packageName === (row.variant_key || row.package_name || ""),
      );
      return {
        id: submitted?.id || String(row.cart_item_id),
        productId: row.product_id_text,
        packageName: submitted?.packageName || row.package_name || "",
        basePackageName: row.package_name || "",
        cartDbItemId: String(row.cart_item_id),
        details: submitted?.details,
        options: submitted?.options,
        rush: submitted?.rush || false,
      };
    });
    await writeAuditLog(connection, userId, "cart.sync", "cart", cartId, { items: metadataItems });
  });
}

export function getCartId(executor, userId) {
  return getOrCreateCart(executor, userId);
}

export function findCartRow(executor, cartId, productId, basePackageName, variantKey) {
  return executor.execute(
    `SELECT ci.id, ci.package_id, ci.quantity, ci.reserved_order_id,
            p.slug AS product_id_text, pp.name AS package_name, ci.variant_key
     FROM cart_items ci
     INNER JOIN product_packages pp ON pp.id = ci.package_id
     INNER JOIN products p ON p.id = pp.product_id
     WHERE ci.cart_id = ? AND p.slug = ? AND pp.name = ? AND ci.variant_key = ?
     LIMIT 1 FOR UPDATE`,
    [cartId, productId, basePackageName, variantKey],
  );
}

export function loadCartMetadata(executor, cartId) {
  return latestAuditPayload(executor, "cart.sync", "cart", cartId);
}
