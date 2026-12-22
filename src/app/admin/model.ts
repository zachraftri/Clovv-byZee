import { categories, daysAgo, localDay, type Data, type Order, type Promotion, type Status } from "./data";

export const money = (value: number) => `Rp${new Intl.NumberFormat("id-ID").format(value)}`;
export const dateText = (value: string) => new Date(`${value}T12:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
export type Range = { from: string; to: string };
export const within = (date: string, range: Range) => (!range.from || date >= range.from) && (!range.to || date <= range.to);
export function rangeFor(period: string): Range {
  return { from: daysAgo(({ today: 0, week: 6, month: 29, year: 364 } as Record<string, number>)[period] ?? 29), to: localDay() };
}
export function promoPercent(items: number, first: boolean, promos: Promotion[], date = localDay()) {
  return Math.min(30, Math.max(0, ...promos.filter((p) => p.active && within(date, p) && items >= p.minimum && (p.kind !== "Pembelian pertama" || first)).map((p) => p.percent)));
}
export function orderTotals(order: Order, paid = 0) {
  if (order.demoTotals) {
    const { subtotal: gross, discount, total: net, dp, due } = order.demoTotals;
    return { gross, discount, net, dp, due, remaining: Math.max(0, net - paid) };
  }
  const gross = order.lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
  const discount = Math.round(gross * Math.max(0, Math.min(30, order.discount)) / 100);
  const net = gross - discount;
  const service = order.lines.reduce((sum, line) => sum + (line.category === categories[0] ? 0 : line.price * line.quantity), 0);
  const netService = service - (gross ? Math.round(discount * service / gross) : 0);
  const dp = Math.round(netService * order.dp / 100);
  return { gross, discount, net, dp, due: net - netService + dp, remaining: Math.max(0, net - paid) };
}
export const verifiedPayment = (data: Data, id: string) => data.transactions.filter((t) => t.orderId === id && t.status === "Terverifikasi").reduce((sum, t) => sum + t.amount, 0);
export function nextStatuses(data: Data, order: Order): Status[] {
  if (order.status === "Dibatalkan" || order.status === "Selesai") return [];
  const paid = verifiedPayment(data, order.id);
  const fullyPaid = orderTotals(order, paid).remaining === 0;
  const next: Status[] = order.status === "Pembayaran terverifikasi" ? ["Diproses"]
    : order.status === "Diproses" && fullyPaid ? ["Dikirim"]
    : order.status === "Dikirim" && fullyPaid ? ["Selesai"] : [];
  return [...next, "Dibatalkan"];
}
export function changeStatus(data: Data, id: string, status: Status): Data {
  const order = data.orders.find((item) => item.id === id);
  if (!order || !nextStatuses(data, order).includes(status)) return data;
  return { ...data,
    orders: data.orders.map((order) => order.id === id ? { ...order, status, history: [{ date: localDay(), message: status }, ...order.history] } : order),
    transactions: status === "Dibatalkan" ? data.transactions.map((item) => item.orderId === id && item.status === "Menunggu verifikasi" ? { ...item, status: "Dibatalkan" } : item) : data.transactions,
  };
}
export function reviewPayment(data: Data, id: string, approve: boolean, reviewer: string, reference = ""): Data {
  const transaction = data.transactions.find((item) => item.id === id && item.status === "Menunggu verifikasi");
  const order = data.orders.find((item) => item.id === transaction?.orderId);
  if (!transaction || !order || ["Dibatalkan", "Selesai"].includes(order.status) || (approve && transaction.amount > orderTotals(order, verifiedPayment(data, order.id)).remaining)) return data;
  const date = localDay(), paid = verifiedPayment(data, order.id);
  const initialVerified = approve && paid + transaction.amount >= orderTotals(order).due;
  const cartIds = new Set(order.demoCartIds ?? []);
  const status = approve ? "Terverifikasi" : "Ditolak";
  return {
    ...data, transactions: data.transactions.map((item) => item.id === id ? { ...item, status, verifiedOn: approve ? date : undefined, reviewedBy: reviewer, reference } : item),
    carts: initialVerified && cartIds.size ? { ...data.carts, [order.customerId]: (data.carts[order.customerId] ?? []).filter((item) => !cartIds.has(item.id)) } : data.carts,
    orders: data.orders.map((item) => item.id === order.id ? {
      ...item, status: ["Menunggu pembayaran", "Menunggu verifikasi", "Pembayaran ditolak"].includes(item.status) ? initialVerified ? "Pembayaran terverifikasi" : approve ? "Menunggu pembayaran" : "Pembayaran ditolak" : item.status,
      history: [{ date, message: `${transaction.id}: pembayaran ${status.toLowerCase()} · ${reviewer}${reference ? ` · ${reference}` : ""}` }, ...item.history],
    } : item),
  };
}
export function metrics(data: Data, range: Range) {
  const orders = data.orders.filter((order) => within(order.date, range));
  const activeOrderIds = new Set(data.orders.filter((order) => order.status !== "Dibatalkan").map((order) => order.id));
  const verified = data.transactions.filter((item) => item.status === "Terverifikasi" && activeOrderIds.has(item.orderId)).map((item) => ({ ...item, date: item.verifiedOn ?? item.date }));
  const transactions = data.transactions.filter((item) => within(item.date, range));
  const paid = verified.filter((item) => within(item.date, range));
  const firstPayments = new Map<string, string>();
  verified.forEach(({ orderId, date }) => { if (!firstPayments.has(orderId) || date < firstPayments.get(orderId)!) firstPayments.set(orderId, date); });
  const capital = data.orders.filter(({ id }) => firstPayments.has(id) && within(firstPayments.get(id)!, range))
    .reduce((sum, order) => sum + order.lines.reduce((cost, line) => cost + line.cost * line.quantity, 0), 0);
  const entries = data.entries.filter((item) => within(item.date, range));
  const sales = paid.reduce((sum, item) => sum + item.amount, 0);
  const income = sales + entries.filter((item) => item.type === "Pemasukan").reduce((sum, item) => sum + item.amount, 0);
  const operational = entries.filter((item) => item.type === "Pengeluaran" && item.category !== "Modal tambahan").reduce((sum, item) => sum + item.amount, 0);
  const extraCapital = entries.filter((item) => item.type === "Pengeluaran" && item.category === "Modal tambahan").reduce((sum, item) => sum + item.amount, 0);
  const expense = capital + extraCapital + operational;
  const productCounts: Record<string, number> = {}, categoryCounts: Record<string, number> = {};
  orders.filter((order) => order.status !== "Dibatalkan" && firstPayments.has(order.id)).forEach((order) => order.lines.forEach((line) => {
    productCounts[line.name] = (productCounts[line.name] ?? 0) + line.quantity;
    categoryCounts[line.category] = (categoryCounts[line.category] ?? 0) + line.quantity;
  }));
  const rank = (values: Record<string, number>) => Object.entries(values).sort((a, b) => b[1] - a[1]);
  return { orders, transactions, paid, sales, income, expense, capital: capital + extraCapital, operational, profit: income - expense, products: rank(productCounts), categories: rank(categoryCounts),
    processing: orders.filter((item) => ["Diproses", "Dikirim"].includes(item.status)).length,
    completed: orders.filter((item) => item.status === "Selesai").length,
    customers: data.customers.filter(({ date }) => !range.to || date <= range.to).length,
  };
}
export function timeline(data: Data, range: Range, maxPoints = 8) {
  const from = new Date(`${range.from}T12:00:00`), to = new Date(`${range.to}T12:00:00`);
  if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) || from > to) return [];
  const days = Math.round((to.getTime() - from.getTime()) / 86400000) + 1;
  const step = Math.ceil(days / maxPoints);
  const at = (offset: number) => { const date = new Date(from); date.setDate(from.getDate() + offset); return localDay(date); };
  return Array.from({ length: Math.ceil(days / step) }, (_, i) => {
    const from = at(i * step), to = at(Math.min(days - 1, (i + 1) * step - 1));
    return { from, to, ...metrics(data, { from, to }) };
  });
}

export function reportTimeline(data: Data, range: Range, grouping: string) {
  const rows: ReturnType<typeof timeline> = [];
  let cursor = range.from;
  while (cursor <= range.to) {
    const date = new Date(`${cursor}T12:00:00`);
    const end = new Date(date);
    if (grouping === "week") end.setDate(date.getDate() + (7 - (date.getDay() || 7)));
    if (grouping === "month") end.setMonth(date.getMonth() + 1, 0);
    if (grouping === "year") end.setMonth(11, 31);
    const to = localDay(end) < range.to ? localDay(end) : range.to;
    rows.push({ from: cursor, to, ...metrics(data, { from: cursor, to }) });
    end.setDate(end.getDate() + 1);
    cursor = localDay(end);
  }
  return rows;
}
