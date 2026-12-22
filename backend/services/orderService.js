import { randomBytes } from "node:crypto";
import { pool, withTransaction } from "../db/pool.js";
import { latestAuditPayload, writeAuditLog } from "./auditLog.js";
import { HttpError } from "../utils/httpError.js";
import { nonNegativeInteger, objectValue, positiveInteger, requiredString } from "../utils/validation.js";
import { findCartRow, getCartId, loadCartMetadata } from "./cartService.js";
import { calculateUnitAmounts, resolvePackageSelection } from "./pricing.js";

const dbToApiStatus = {
  waiting_payment: "pending",
  waiting_verification: "verification",
  verified: "paid",
  processing: "processing",
  shipped: "shipped",
  completed: "completed",
  rejected: "rejected",
  cancelled: "cancelled",
};
const adminApiToDbStatus = new Map([
  ["processing", "processing"],
  ["shipped", "shipped"],
  ["completed", "completed"],
  ["cancelled", "cancelled"],
]);
const adminStatusLabels = {
  processing: "Diproses",
  shipped: "Dikirim",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};

export function canAdminChangeOrderStatus(currentStatus, nextApiStatus, remainingAmount) {
  const nextStatus = adminApiToDbStatus.get(nextApiStatus);
  if (!nextStatus) return false;
  if (nextStatus === "cancelled") return !["cancelled", "completed"].includes(currentStatus);
  if (currentStatus === "verified" && nextStatus === "processing") return true;
  if (currentStatus === "processing" && nextStatus === "shipped") return Number(remainingAmount) === 0;
  if (currentStatus === "shipped" && nextStatus === "completed") return Number(remainingAmount) === 0;
  return false;
}

function orderNumber() {
  return `NX-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

function splitDiscount(lines, discountAmount) {
  const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
  if (!subtotal) return lines.map((line) => ({ ...line, discount: 0 }));
  const allocations = lines.map((line) => Number(BigInt(discountAmount) * BigInt(line.lineTotal) / BigInt(subtotal)));
  let unallocated = discountAmount - allocations.reduce((sum, value) => sum + value, 0);
  for (let index = 0; unallocated > 0; index = (index + 1) % lines.length) {
    if (allocations[index] < lines[index].lineTotal) {
      allocations[index] += 1;
      unallocated -= 1;
    }
  }
  return lines.map((line, index) => ({ ...line, discount: allocations[index] }));
}

function promotionDiscount(promotion, subtotal) {
  if (!promotion) return 0;
  const discountValue = nonNegativeInteger(promotion.discount_value);
  let amount = promotion.discount_type === "percent"
    ? Number((BigInt(subtotal) * BigInt(Math.min(discountValue, 100)) + 50n) / 100n)
    : discountValue;
  if (promotion.max_discount_amount !== null) {
    amount = Math.min(amount, nonNegativeInteger(promotion.max_discount_amount));
  }
  return Math.max(0, Math.min(subtotal, amount));
}

async function findPromotion(connection, userId, subtotal, itemCount) {
  const [paidRows] = await connection.execute(
    `SELECT COUNT(*) AS count FROM orders
     WHERE user_id = ? AND remaining_amount = 0
       AND status IN ('verified', 'processing', 'shipped', 'completed')`,
    [userId],
  );
  const isFirstPaidOrder = Number(paidRows[0].count) === 0;
  const [promotions] = await connection.execute(
    `SELECT id, code, discount_type, discount_value, min_order_amount,
            max_discount_amount, is_first_order_only
     FROM promotions
     WHERE is_active = 1
       AND (starts_at IS NULL OR starts_at <= NOW())
       AND (ends_at IS NULL OR ends_at >= NOW())
       AND min_order_amount <= ?
     ORDER BY is_first_order_only DESC, discount_value DESC
     FOR UPDATE`,
    [subtotal],
  );
  const [redemptions] = await connection.execute(
    `SELECT pr.promotion_id FROM promotion_redemptions pr
     INNER JOIN promotions p ON p.id = pr.promotion_id
     INNER JOIN orders o ON o.id = pr.order_id
     WHERE pr.user_id = ? AND p.is_first_order_only = 1 AND o.status <> 'cancelled'`,
    [userId],
  );
  const alreadyReservedFirstPromo = new Set(redemptions.map((row) => String(row.promotion_id)));
  const promo = promotions.find((candidate) => {
    if (Number(candidate.is_first_order_only) === 1) {
      return isFirstPaidOrder && !alreadyReservedFirstPromo.has(String(candidate.id));
    }
    return itemCount >= 2;
  });
  return promo || null;
}

async function selectLines(connection, requestItems, source) {
  const lines = [];
  const cartItems = [];
  const cartSlots = new Set();
  for (let index = 0; index < requestItems.length; index += 1) {
    const raw = objectValue(requestItems[index], `items.${index}`);
    if (!raw) throw new HttpError(422, "Data tidak valid.", { [`items.${index}`]: ["Item harus berupa objek."] });
    const productId = requiredString(raw.productId, `items.${index}.productId`, { max: 60 });
    const packageName = requiredString(raw.package, `items.${index}.package`, { max: 120 });
    const quantity = positiveInteger(raw.quantity, `items.${index}.quantity`, 99);
    const rush = Boolean(raw.rush);
    const details = typeof raw.details === "string" ? raw.details.slice(0, 2000) : undefined;
    const options = objectValue(raw.options, `items.${index}.options`);
    const packageSelection = resolvePackageSelection(productId, packageName, options || {});

    const [products] = await connection.execute(
      `SELECT p.id, p.slug AS sku, p.name, p.is_available, c.slug AS category_slug
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.slug = ? LIMIT 1 FOR UPDATE`,
      [productId],
    );
    const product = products[0];
    if (!product || Number(product.is_available) !== 1) {
      throw new HttpError(422, "Produk tidak tersedia.", { [`items.${index}.productId`]: ["Pilih produk yang masih tersedia."] });
    }

    const [packages] = await connection.execute(
      `SELECT id, name, sale_price, cost_price, is_available
       FROM product_packages
       WHERE product_id = ? AND name = ? LIMIT 1 FOR UPDATE`,
      [product.id, packageSelection.name],
    );
    const packageRow = packages[0] || null;
    if (!packageRow || Number(packageRow.is_available) !== 1) {
      throw new HttpError(422, "Paket produk tidak tersedia.", { [`items.${index}.package`]: ["Pilih paket yang masih tersedia."] });
    }

    const basePrice = nonNegativeInteger(packageRow.sale_price);
    if (basePrice < 1) {
      throw new HttpError(422, "Harga produk belum dikonfigurasi.", {
        [`items.${index}.productId`]: ["Produk belum memiliki harga yang valid."],
      });
    }
    const { unitPrice, unitCost, dpPercent } = calculateUnitAmounts({
      productId,
      categorySlug: product.category_slug,
      basePriceValue: basePrice,
      costPriceValue: packageRow.cost_price,
      selection: packageSelection,
      rush,
    });
    const lineTotal = Number(BigInt(unitPrice) * BigInt(quantity));
    if (!Number.isSafeInteger(lineTotal)) throw new HttpError(422, "Nominal pesanan terlalu besar.");

    let cartItem = null;
    if (raw.id !== undefined) {
      const externalCartId = String(raw.id).slice(0, 100);
      const slot = `${productId}:${packageName}`;
      if (cartSlots.has(slot)) {
        throw new HttpError(422, "Keranjang memiliki item duplikat.", { items: ["Gabungkan produk dan paket yang sama."] });
      }
      cartSlots.add(slot);
      cartItem = {
        externalCartId,
        productId,
        packageName,
        basePackageName: packageRow.name,
        quantity,
        options,
        details,
        rush,
      };
    }

    lines.push({
      productId: product.id,
      productSku: product.sku,
      productName: product.name,
      packageId: packageRow.id,
      packageName,
      basePackageName: packageRow.name,
      quantity,
      unitPrice,
      unitCost,
      lineTotal,
      dpPercent,
      options,
      details,
      rush,
    });
    if (source === "cart" && cartItem) cartItems.push(cartItem);
  }
  return { lines, cartItems };
}

export async function createOrder(userId, body) {
  const key = requiredString(body?.key, "key", { max: 100 });
  if (!Array.isArray(body?.items) || body.items.length < 1 || body.items.length > 50) {
    throw new HttpError(422, "Data tidak valid.", { items: ["Pilih 1-50 item untuk checkout."] });
  }
  const customer = objectValue(body.customer, "customer");
  if (!customer) throw new HttpError(422, "Data tidak valid.", { customer: ["Data pelanggan wajib diisi."] });
  const customerName = requiredString(customer.name, "customer.name", { min: 2, max: 120 });
  const whatsapp = requiredString(customer.whatsapp, "customer.whatsapp", { min: 8, max: 30 });
  const address = typeof customer.address === "string" ? customer.address.slice(0, 2000) : "";
  const source = body.source === "direct" ? "direct" : body.source === "cart" ? "cart" : null;
  if (!source) throw new HttpError(422, "Data tidak valid.", { source: ["source harus cart atau direct."] });

  return withTransaction(async (connection) => {
    const [userRows] = await connection.execute("SELECT id FROM users WHERE id = ? FOR UPDATE", [userId]);
    if (!userRows.length) throw new HttpError(401, "Sesi pengguna tidak valid.");
    const [existing] = await connection.execute(
      "SELECT id, user_id, order_number FROM orders WHERE checkout_key = ? LIMIT 1",
      [key],
    );
    if (existing.length) {
      if (String(existing[0].user_id) !== String(userId)) throw new HttpError(409, "Checkout key telah digunakan.");
      return readOrder(connection, existing[0].order_number, userId);
    }
    const { lines, cartItems } = await selectLines(connection, body.items, source);
    if (source === "cart" && cartItems.length !== body.items.length) {
      throw new HttpError(422, "Keranjang tidak valid.", { items: ["Item keranjang harus memiliki ID."] });
    }

    let cartId = null;
    let cartMetadata = { items: [] };
    const matchedCartRows = [];
    if (source === "cart") {
      cartId = await getCartId(connection, userId);
      cartMetadata = await loadCartMetadata(connection, cartId);
      for (const item of cartItems) {
        const [rows] = await findCartRow(
          connection,
          cartId,
          item.productId,
          item.basePackageName,
          item.packageName,
        );
        const row = rows[0];
        const meta = (cartMetadata.items || []).find((entry) =>
          entry.productId === item.productId && entry.packageName === item.packageName,
        );
        if (!row || !meta || String(meta.id) !== item.externalCartId || Number(row.quantity) !== item.quantity) {
          throw new HttpError(409, "Keranjang berubah. Muat ulang keranjang sebelum checkout.");
        }
        if (row.reserved_order_id !== null) throw new HttpError(409, "Item keranjang sudah dipesan.");
        matchedCartRows.push({ row, meta });
      }
    }

    const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
    if (!Number.isSafeInteger(subtotal)) throw new HttpError(422, "Nominal pesanan terlalu besar.");
    const promo = await findPromotion(connection, userId, subtotal, lines.reduce((sum, line) => sum + line.quantity, 0));
    const discount = promotionDiscount(promo, subtotal);
    const discountedLines = splitDiscount(lines, discount);
    const total = subtotal - discount;
    let dpAmount = 0;
    let serviceBalance = 0;
    for (const line of discountedLines) {
      const lineNet = line.lineTotal - line.discount;
      if (line.dpPercent === 0) {
        dpAmount += lineNet;
        continue;
      }
      const dp = Number((BigInt(lineNet) * BigInt(line.dpPercent) + 50n) / 100n);
      dpAmount += dp;
      serviceBalance += lineNet - dp;
    }
    const due = total - serviceBalance;
    const percent = subtotal ? Math.round(discount * 100 / subtotal) : 0;
    if (![dpAmount, serviceBalance, due, total].every(Number.isSafeInteger)) {
      throw new HttpError(422, "Nominal pesanan terlalu besar.");
    }

    const number = orderNumber();
    const orderStatus = due === 0 ? "verified" : "waiting_payment";
    const [orderResult] = await connection.execute(
      `INSERT INTO orders
        (order_number, checkout_key, user_id, customer_name, customer_whatsapp, customer_address,
         status, subtotal, discount_amount, total_amount, dp_required,
         paid_amount, remaining_amount)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [number, key, userId, customerName, whatsapp, address || null, orderStatus, subtotal, discount, total, dpAmount, serviceBalance],
    );
    const orderId = orderResult.insertId;
    const orderItemMeta = [];
    for (let index = 0; index < discountedLines.length; index += 1) {
      const line = discountedLines[index];
      const [itemResult] = await connection.execute(
        `INSERT INTO order_items
          (order_id, product_id, package_id, product_name_snapshot, package_name_snapshot,
           unit_price_snapshot, unit_cost_snapshot, discount_snapshot, quantity, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [orderId, line.productId, line.packageId, line.productName, line.packageName,
          line.unitPrice, line.unitCost, line.discount, line.quantity, line.lineTotal - line.discount],
      );
      const cartRow = matchedCartRows[index]?.row;
      orderItemMeta.push({
        orderItemId: String(itemResult.insertId),
        cartItemId: cartRow ? String(matchedCartRows[index].meta.id) : null,
        cartDbItemId: cartRow ? String(cartRow.id) : null,
        productId: line.productSku,
        packageName: line.packageName || "",
        options: line.options,
        details: line.details,
        rush: line.rush,
      });
    }

    if (promo) {
      await connection.execute(
        `INSERT INTO promotion_redemptions (promotion_id, user_id, order_id, discount_applied)
         VALUES (?, ?, ?, ?)`,
        [promo.id, userId, orderId, discount],
      );
    }
    if (source === "cart" && due > 0) {
      for (const { row } of matchedCartRows) {
        await connection.execute("UPDATE cart_items SET reserved_order_id = ? WHERE id = ?", [orderId, row.id]);
      }
    }
    if (source === "cart" && due === 0) {
      for (const { row } of matchedCartRows) {
        await connection.execute("DELETE FROM cart_items WHERE id = ?", [row.id]);
      }
    }
    await connection.execute(
      `INSERT INTO order_status_history (order_id, old_status, new_status, note, changed_by)
       VALUES (?, NULL, ?, ?, ?)`,
      [orderId, orderStatus, due === 0 ? "Pesanan tanpa pembayaran dibuat melalui checkout." : "Pesanan dibuat melalui checkout.", userId],
    );
    await writeAuditLog(connection, userId, "order.snapshot", "order", number, {
      source,
      cartId: cartId ? String(cartId) : null,
      items: orderItemMeta,
      totals: { subtotal, discount, total, dp: dpAmount, due, initialDue: due, remaining: serviceBalance, percent },
    });
    return readOrder(connection, number, userId);
  });
}

function mapStatus(status) {
  return dbToApiStatus[status] || "pending";
}

export async function readOrder(executor, orderNumberValue, userId) {
  const [rows] = await executor.execute(
    `SELECT id, order_number, user_id, status, subtotal, discount_amount, total_amount,
            dp_required, paid_amount, remaining_amount, created_at, updated_at
     FROM orders WHERE order_number = ? AND user_id = ? LIMIT 1`,
    [orderNumberValue, userId],
  );
  if (!rows.length) throw new HttpError(404, "Pesanan tidak ditemukan.");
  const order = rows[0];
  const metadata = await latestAuditPayload(executor, "order.snapshot", "order", order.order_number);
  const [items] = await executor.execute(
    `SELECT id, product_id, package_id, product_name_snapshot, package_name_snapshot,
            unit_price_snapshot, unit_cost_snapshot, discount_snapshot, quantity, line_total
     FROM order_items WHERE order_id = ? ORDER BY id`,
    [order.id],
  );
  const [payments] = await executor.execute(
    `SELECT payment_ref, payment_type, amount, status, proof_reference, created_at, verified_at
     FROM payments WHERE order_id = ? ORDER BY id`,
    [order.id],
  );
  const [history] = await executor.execute(
    `SELECT old_status, new_status, note, created_at
     FROM order_status_history WHERE order_id = ? ORDER BY id`,
    [order.id],
  );
  const totalsMeta = metadata.totals || {};
  const initialDue = nonNegativeInteger(totalsMeta.initialDue ?? Number(order.total_amount) - Number(order.remaining_amount));
  const remaining = nonNegativeInteger(order.remaining_amount);
  const paidCartItemIds = Number(order.paid_amount) >= initialDue
    ? (metadata.items || []).map((item) => item.cartItemId).filter(Boolean)
    : [];
  return {
    id: order.order_number,
    status: mapStatus(order.status),
    totals: {
      subtotal: nonNegativeInteger(order.subtotal),
      discount: nonNegativeInteger(order.discount_amount),
      total: nonNegativeInteger(order.total_amount),
      due: initialDue,
      remaining,
      dp: nonNegativeInteger(totalsMeta.dp ?? order.dp_required),
      percent: nonNegativeInteger(totalsMeta.percent || 0),
    },
    paidCartItemIds,
    items: items.map((item) => {
      const extra = (metadata.items || []).find((entry) => entry.orderItemId === String(item.id)) || {};
      return {
        id: String(item.id),
        productId: extra.productId || undefined,
        name: item.product_name_snapshot,
        package: extra.packageName || item.package_name_snapshot || "",
        quantity: Number(item.quantity),
        price: nonNegativeInteger(item.unit_price_snapshot),
        lineTotal: nonNegativeInteger(item.line_total),
        discount: nonNegativeInteger(item.discount_snapshot),
        details: extra.details,
        options: extra.options,
        rush: Boolean(extra.rush),
      };
    }),
    payments: payments.map((payment) => ({
      paymentRef: payment.payment_ref,
      paymentType: payment.payment_type,
      amount: nonNegativeInteger(payment.amount),
      status: payment.status === "pending" ? "pending_verification" : payment.status,
      proofReference: payment.proof_reference || undefined,
      createdAt: payment.created_at,
      verifiedAt: payment.verified_at,
    })),
    history: history.map((entry) => ({
      fromStatus: entry.old_status || null,
      toStatus: entry.new_status,
      note: entry.note || "",
      createdAt: entry.created_at,
    })),
    createdAt: order.created_at,
  };
}

export async function listOrders(userId) {
  const [rows] = await pool.execute(
    "SELECT order_number FROM orders WHERE user_id = ? ORDER BY created_at DESC, id DESC",
    [userId],
  );
  const result = [];
  for (const row of rows) result.push(await readOrder(pool, row.order_number, userId));
  return result;
}

export async function orderOwner(orderNumberValue) {
  const [rows] = await pool.execute("SELECT user_id FROM orders WHERE order_number = ? LIMIT 1", [orderNumberValue]);
  return rows[0]?.user_id ?? null;
}

export async function changeOrderStatus(orderNumberValue, adminId, nextApiStatus) {
  const orderNumberValueNormalized = requiredString(orderNumberValue, "orderNumber", { max: 50 });
  if (typeof nextApiStatus !== "string" || !adminApiToDbStatus.has(nextApiStatus)) {
    throw new HttpError(422, "Data tidak valid.", {
      status: ["Status pesanan tidak valid."],
    });
  }

  return withTransaction(async (connection) => {
    const [orders] = await connection.execute(
      `SELECT id, order_number, status, remaining_amount
       FROM orders WHERE order_number = ? LIMIT 1 FOR UPDATE`,
      [orderNumberValueNormalized],
    );
    if (!orders.length) throw new HttpError(404, "Pesanan tidak ditemukan.");
    const order = orders[0];
    if (!canAdminChangeOrderStatus(order.status, nextApiStatus, order.remaining_amount)) {
      throw new HttpError(409, "Status pesanan tidak dapat diubah ke status tersebut.");
    }

    const nextStatus = adminApiToDbStatus.get(nextApiStatus);
    await connection.execute("UPDATE orders SET status = ? WHERE id = ?", [nextStatus, order.id]);
    await connection.execute(
      `INSERT INTO order_status_history (order_id, old_status, new_status, note, changed_by)
       VALUES (?, ?, ?, ?, ?)`,
      [order.id, order.status, nextStatus, `Status pesanan diubah menjadi ${adminStatusLabels[nextApiStatus]}.`, adminId],
    );
    if (nextStatus === "cancelled") {
      await connection.execute("UPDATE cart_items SET reserved_order_id = NULL WHERE reserved_order_id = ?", [order.id]);
    }

    return { orderId: order.order_number, status: mapStatus(nextStatus) };
  });
}

export async function verifyPayment(paymentRef, adminId, approve, note) {
  const reference = requiredString(paymentRef, "paymentRef", { max: 50 });
  if (typeof approve !== "boolean") {
    throw new HttpError(422, "Data tidak valid.", { approve: ["approve harus berupa boolean."] });
  }
  const adminNote = typeof note === "string" ? note.slice(0, 2000) : null;

  return withTransaction(async (connection) => {
    const [paymentReferences] = await connection.execute(
      "SELECT id, order_id FROM payments WHERE payment_ref = ? LIMIT 1",
      [reference],
    );
    if (!paymentReferences.length) throw new HttpError(404, "Pembayaran tidak ditemukan.");
    const [orderRows] = await connection.execute(
      `SELECT id, order_number, user_id, status, total_amount, remaining_amount, paid_amount
       FROM orders WHERE id = ? LIMIT 1 FOR UPDATE`,
      [paymentReferences[0].order_id],
    );
    const order = orderRows[0];
    const [paymentRows] = await connection.execute(
      "SELECT id, order_id, amount, status FROM payments WHERE id = ? AND payment_ref = ? LIMIT 1 FOR UPDATE",
      [paymentReferences[0].id, reference],
    );
    if (!paymentRows.length) throw new HttpError(404, "Pembayaran tidak ditemukan.");
    const payment = paymentRows[0];
    if (payment.status !== "pending") throw new HttpError(409, "Pembayaran sudah ditinjau.");
    if (["cancelled", "completed"].includes(order.status)) throw new HttpError(409, "Pesanan sudah ditutup.");

    const status = approve ? "verified" : "rejected";
    await connection.execute(
      `UPDATE payments
       SET status = ?, admin_note = ?, verified_by = ?, verified_at = ?
       WHERE id = ? AND status = 'pending'`,
      [status, adminNote, approve ? adminId : null, approve ? new Date() : null, payment.id],
    );

    const [sumRows] = await connection.execute(
      `SELECT COALESCE(SUM(amount), 0) AS paid FROM payments
       WHERE order_id = ? AND status = 'verified' AND payment_type <> 'refund'`,
      [order.id],
    );
    const paidAmount = nonNegativeInteger(sumRows[0].paid);
    const remaining = Math.max(0, Number(order.total_amount) - paidAmount);
    const snapshot = await latestAuditPayload(connection, "order.snapshot", "order", order.order_number);
    const initialDue = nonNegativeInteger(snapshot.totals?.initialDue ?? order.total_amount);
    let nextStatus = order.status;
    if (!approve) {
      nextStatus = paidAmount >= initialDue ? "verified" : "rejected";
    } else if (paidAmount >= initialDue) {
      nextStatus = "verified";
    } else {
      nextStatus = "waiting_payment";
    }
    await connection.execute(
      "UPDATE orders SET status = ?, paid_amount = ?, remaining_amount = ? WHERE id = ?",
      [nextStatus, paidAmount, remaining, order.id],
    );
    await connection.execute(
      `INSERT INTO order_status_history (order_id, old_status, new_status, note, changed_by)
       VALUES (?, ?, ?, ?, ?)`,
      [order.id, order.status, nextStatus, `Pembayaran ${reference} ${status}.`, adminId],
    );
    const paidCartItemIds = approve && paidAmount >= initialDue
      ? (snapshot.items || []).map((item) => item.cartItemId).filter(Boolean)
      : [];
    if (paidCartItemIds.length && snapshot.cartId) {
      for (const dbItemId of (snapshot.items || []).map((item) => item.cartDbItemId).filter(Boolean)) {
        await connection.execute(
          `DELETE ci FROM cart_items ci
           INNER JOIN carts c ON c.id = ci.cart_id
           WHERE ci.id = ? AND c.id = ? AND c.user_id = ?`,
          [dbItemId, snapshot.cartId, order.user_id],
        );
      }
    }
    return {
      paymentRef: reference,
      paymentStatus: status,
      orderId: order.order_number,
      orderStatus: mapStatus(nextStatus),
      paidAmount,
      remaining,
    };
  });
}

export async function submitPayment(orderNumberValue, userId, body) {
  const paymentRef = requiredString(body?.paymentRef, "paymentRef", { max: 50 });
  if (!/^[a-zA-Z0-9._-]+$/.test(paymentRef)) {
    throw new HttpError(422, "Data tidak valid.", { paymentRef: ["paymentRef hanya boleh berisi huruf, angka, titik, garis bawah, dan tanda hubung."] });
  }
  const amount = positiveInteger(body?.amount, "amount");
  const proofReference = body?.proofReference === undefined
    ? null
    : requiredString(body.proofReference, "proofReference", { max: 255 });

  return withTransaction(async (connection) => {
    const [orders] = await connection.execute(
      `SELECT id, order_number, user_id, status, total_amount, remaining_amount
       FROM orders WHERE order_number = ? AND user_id = ? LIMIT 1 FOR UPDATE`,
      [orderNumberValue, userId],
    );
    if (!orders.length) throw new HttpError(404, "Pesanan tidak ditemukan.");
    const order = orders[0];
    if (["cancelled", "completed"].includes(order.status)) throw new HttpError(409, "Pesanan sudah ditutup.");
    const snapshot = await latestAuditPayload(connection, "order.snapshot", "order", order.order_number);
    const remaining = Number(order.remaining_amount);
    const expected = order.status === "verified" ? remaining : nonNegativeInteger(snapshot.totals?.initialDue ?? order.total_amount);
    if (!expected || amount !== expected) {
      throw new HttpError(422, "Nominal pembayaran tidak sesuai.", {
        amount: [`Nominal yang harus dibayar saat ini adalah ${expected} rupiah.`],
      });
    }
    const [pendingPayments] = await connection.execute(
      "SELECT id FROM payments WHERE order_id = ? AND status = 'pending' LIMIT 1 FOR UPDATE",
      [order.id],
    );
    if (pendingPayments.length) throw new HttpError(409, "Pembayaran sebelumnya masih menunggu verifikasi.");
    const paymentType = order.status === "verified"
      ? "settlement"
      : Number(order.total_amount) === amount ? "full" : "dp";
    await connection.execute(
      `INSERT INTO payments (payment_ref, order_id, payment_type, amount, proof_reference)
       VALUES (?, ?, ?, ?, ?)`,
      [paymentRef, order.id, paymentType, amount, proofReference],
    );
    await connection.execute(
      "UPDATE orders SET status = 'waiting_verification' WHERE id = ?",
      [order.id],
    );
    await connection.execute(
      `INSERT INTO order_status_history (order_id, old_status, new_status, note, changed_by)
       VALUES (?, ?, 'waiting_verification', ?, ?)`,
      [order.id, order.status, `Bukti QRIS ${paymentRef} diajukan.`, userId],
    );
    return {
      paymentRef,
      orderId: order.order_number,
      paymentType,
      amount,
      status: "pending_verification",
    };
  });
}
