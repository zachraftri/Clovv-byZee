import type { CartItem, CheckoutOrder, Totals } from "../commerce";
import { demoSession } from "./auth";
import { categories, localDay, type Data, type Order } from "./data";
import { verifiedPayment } from "./model";
import { getData, newId, updateData, upsert } from "./store";

function customer() {
  const user = demoSession();
  if (user?.role !== "customer") throw new Error("Masuk sebagai pelanggan terlebih dahulu.");
  return user;
}

export function getDemoOrder(id: string): CheckoutOrder {
  const data = getData(), user = customer();
  const item = data.orders.find((order) => order.id === id && order.customerId === user.id);
  const totals = item?.demoTotals;
  if (!item || !totals) throw new Error("Pesanan simulasi tidak ditemukan.");
  const received = verifiedPayment(data, id);
  const initialPaid = received >= totals.due;
  const outstanding = Math.max(0, totals.total - received);
  const payments = data.transactions.filter((entry) => entry.orderId === id);
  const awaitingReview = payments.some((entry) => entry.status === "Menunggu verifikasi");
  const closed = item.status === "Dibatalkan" || item.status === "Selesai";
  const proofAmount = closed || awaitingReview ? 0 : Math.min(outstanding, initialPaid ? outstanding : totals.due - received);
  return { id, totals, status: ({ "Dibatalkan": "cancelled", "Selesai": "completed", "Dikirim": "shipped", "Diproses": "processing", "Pembayaran terverifikasi": "paid", "Pembayaran ditolak": "rejected", "Menunggu verifikasi": "verification", "Menunggu pembayaran": "pending" } as const)[item.status],
    paidCartItemIds: initialPaid ? item.demoCartIds ?? [] : [],
    demo: { fulfillment: item.status, items: item.lines.map(({ name, package: option, quantity }) => `${name}${option ? ` · ${option}` : ""} × ${quantity}`).join(", "), outstanding, proofAmount, date: item.date, payments, history: item.history,
      paymentLabel: item.status === "Dibatalkan" ? "Dibatalkan" : awaitingReview ? "Menunggu verifikasi" : payments[0]?.status === "Ditolak" ? "Pembayaran ditolak" : received ? outstanding ? "DP terverifikasi" : "Pembayaran terverifikasi" : "Menunggu pembayaran" } };
}

const reservedCartIds = (data: Data, userId: string) => new Set(data.orders
  .filter((order) => order.customerId === userId && order.status !== "Dibatalkan")
  .flatMap((order) => order.demoCartIds ?? []));
export function demoCart() {
  const id = customer().id, data = getData(), reserved = reservedCartIds(data, id);
  return (data.carts[id] ?? []).filter((item) => !reserved.has(item.id));
}
export function saveDemoCart(items: CartItem[]) {
  const id = customer().id;
  updateData((data) => {
    const reserved = reservedCartIds(data, id);
    const held = (data.carts[id] ?? []).filter((item) => reserved.has(item.id));
    return { ...data, carts: { ...data.carts, [id]: [...held, ...items.filter((item) => !reserved.has(item.id))] } };
  });
}

export function createDemoOrder(items: CartItem[], totals: Totals, contact: { whatsapp: string; address: string }, key: string, source: "cart" | "direct") {
  const user = customer(), data = getData();
  const id = `NX-${key.toUpperCase()}`, date = localDay();
  if (data.orders.some((item) => item.id === id)) return getDemoOrder(id);
  const reserved = reservedCartIds(data, user.id);
  if (!items.length || source === "cart" && items.some((item) => reserved.has(item.id))) throw new Error("Pilihan ini sudah memiliki pesanan. Lihat riwayat akun.");
  const order: Order = { id, date, customerId: user.id, discount: totals.percent, dp: 50, status: "Menunggu pembayaran", contact,
    demoTotals: totals,
    demoCartIds: source === "cart" ? items.map((item) => item.id) : [],
    lines: items.map((item) => ({
      productId: item.productId, name: item.name, quantity: item.quantity, package: item.package, details: item.details,
      category: item.productId === "design" ? categories[1] : item.productId === "video" ? categories[2] : categories[0],
      price: Math.round(item.price * (item.rush ? 1.1 : 1)), cost: data.products.find((product) => product.id === item.productId)?.cost ?? 0,
    })),
    history: [{ date, message: "Menunggu pembayaran" }],
  };
  updateData((current) => {
    const profile = current.customers.find((item) => item.id === user.id) ?? { id: user.id, name: user.name, email: user.email, date };
    const saved = current.carts[user.id] ?? [];
    return { ...current, customers: upsert(current.customers, { ...profile, ...contact }), orders: [order, ...current.orders],
      carts: source === "cart" ? { ...current.carts, [user.id]: [...saved.filter((item) => !order.demoCartIds?.includes(item.id)), ...items] } : current.carts };
  });
  return getDemoOrder(id);
}

export function demoProofLink(id: string, amount: number) {
  return `https://wa.me/6285808899592?text=${encodeURIComponent(`Halo NEXORA, saya ingin mengirim bukti QRIS.\nID pesanan: ${id}\nNominal: Rp${new Intl.NumberFormat("id-ID").format(amount)}\nSaya akan melampirkan bukti pembayaran di chat ini.`)}`;
}
export function submitDemoProof(id: string, simulated: boolean) {
  const order = getDemoOrder(id);
  const amount = order.demo?.proofAmount ?? 0;
  if (!amount) return order;
  const date = localDay();
  let txn = newId("TRX");
  while (getData().transactions.some((item) => item.id === txn)) txn = newId("TRX");
  updateData((data) => ({ ...data,
    orders: data.orders.map((item) => item.id === id ? { ...item, status: ["pending", "rejected"].includes(order.status) ? "Menunggu verifikasi" : item.status,
      history: [{ date, message: `${txn}: ${simulated ? "Bukti contoh diajukan" : "Pelanggan melaporkan pengiriman bukti via WhatsApp"}` }, ...item.history] } : item),
    transactions: [{ id: txn, orderId: id, date, amount, status: "Menunggu verifikasi", method: simulated ? "Bukti QRIS contoh" : "QRIS · WhatsApp (konfirmasi pelanggan)" }, ...data.transactions],
  }));
  return getDemoOrder(id);
}
export const demoHistory = () => {
  const id = customer().id;
  return getData().orders.filter((item) => item.customerId === id && item.demoTotals).map((item) => getDemoOrder(item.id));
};
