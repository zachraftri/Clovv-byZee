import { ApiError } from "./apiClient";
import { useMockData } from "./sessionStorage";

export type AdminPayment = {
  ref: string;
  type: string;
  amount: number;
  status: string;
  proofReference?: string;
  adminNote?: string;
  createdAt: string;
  verifiedAt: string | null;
};

export type AdminOrder = {
  id: string;
  customerId: string;
  customerName: string;
  whatsapp: string;
  status: string;
  subtotal: number;
  discount: number;
  total: number;
  paid: number;
  remaining: number;
  createdAt: string;
  due: number;
  items: { name: string; package: string; quantity: number; unitPrice: number; unitCost: number; total: number; category: string }[];
  payments: AdminPayment[];
  history: { oldStatus: string | null; newStatus: string; note: string; createdAt: string }[];
};

export type AdminCustomer = {
  id: string;
  name: string;
  orderCount: number;
  totalSpent: number;
};

export type AdminFinanceSummary = {
  from: string | null;
  to: string | null;
  revenue: number;
  refunds: number;
  expenses: number;
  cashAdjustments: number;
  net: number;
};

export type AdminTransaction = {
  ref: string;
  orderId: string;
  customerName: string;
  type: string;
  amount: number;
  status: string;
  proofReference?: string;
  adminNote?: string;
  createdAt: string;
  verifiedAt: string | null;
};

export type AdminExpense = {
  id: string;
  description: string;
  amount: number;
  date: string;
  category: string;
  type: "income" | "expense";
};

const BASE = (import.meta.env.VITE_API_BASE_URL || "/api/nexora").replace(/\/+$/, "");

const orderStatusAliases: Record<string, string> = {
  waiting_payment: "pending",
  waiting_verification: "verification",
  pending_verification: "verification",
  verified: "paid",
};

function normalizeOrder(order: AdminOrder): AdminOrder {
  return {
    ...order,
    status: orderStatusAliases[order.status] ?? order.status,
    payments: order.payments.map((payment) => ({
      ...payment,
      status: payment.status === "pending_verification" ? "pending" : payment.status,
    })),
  };
}

async function call<T>(path: string, method = "GET", data?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      method,
      credentials: "include",
      cache: "no-store",
      headers: data === undefined ? { Accept: "application/json" } : { Accept: "application/json", "Content-Type": "application/json" },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
  } catch {
    throw new ApiError("Tidak dapat terhubung ke layanan NEXORA.");
  }
  let payload: unknown;
  if (response.status !== 204 && response.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    try { payload = await response.json(); } catch { payload = undefined; }
  }
  if (!response.ok) {
    const message = payload && typeof payload === "object" && typeof (payload as { message?: unknown }).message === "string"
      ? (payload as { message: string }).message
      : "Permintaan tidak dapat diproses. Silakan coba lagi.";
    throw new ApiError(message, response.status);
  }
  return payload as T;
}

export const adminApi = {
  async orders(): Promise<AdminOrder[]> {
    if (useMockData) return [];
    return (await call<AdminOrder[]>("/admin/orders")).map(normalizeOrder);
  },
  async customers(): Promise<AdminCustomer[]> {
    if (useMockData) return [];
    return call<AdminCustomer[]>("/admin/customers");
  },
  async financeSummary(from: string, to: string): Promise<AdminFinanceSummary> {
    if (useMockData) throw new Error("Ringkasan keuangan backend tidak tersedia di mode simulasi.");
    const query = new URLSearchParams({ from, to });
    return call<AdminFinanceSummary>(`/admin/finance/summary?${query}`);
  },
  async transactions(from: string, to: string): Promise<AdminTransaction[]> {
    if (useMockData) throw new Error("Riwayat transaksi backend tidak tersedia di mode simulasi.");
    const query = new URLSearchParams({ from, to });
    return call<AdminTransaction[]>(`/admin/transactions?${query}`);
  },
  async expenses(from: string, to: string): Promise<AdminExpense[]> {
    if (useMockData) throw new Error("Catatan keuangan backend tidak tersedia di mode simulasi.");
    const query = new URLSearchParams({ from, to });
    return call<AdminExpense[]>(`/admin/finance/expenses?${query}`);
  },
  async saveExpense(expense: Omit<AdminExpense, "id">, id?: string): Promise<AdminExpense> {
    if (useMockData) throw new Error("Penyimpanan catatan keuangan backend tidak tersedia di mode simulasi.");
    return id
      ? call<AdminExpense>(`/admin/finance/expenses/${encodeURIComponent(id)}`, "PATCH", expense)
      : call<AdminExpense>("/admin/finance/expenses", "POST", expense);
  },
  async deleteExpense(id: string): Promise<void> {
    if (useMockData) throw new Error("Penghapusan catatan keuangan backend tidak tersedia di mode simulasi.");
    await call<void>(`/admin/finance/expenses/${encodeURIComponent(id)}`, "DELETE");
  },
  async updateOrderStatus(orderNumber: string, status: string): Promise<void> {
    if (useMockData) throw new Error("Perubahan pesanan backend tidak tersedia di mode simulasi.");
    await call(`/admin/orders/${encodeURIComponent(orderNumber)}/status`, "PATCH", { status });
  },
  async verify(paymentRef: string, approve: boolean, note?: string): Promise<void> {
    if (useMockData) throw new Error("Verifikasi pembayaran nyata tidak tersedia di mode simulasi.");
    await call(`/admin/payments/${encodeURIComponent(paymentRef)}/verify`, "PATCH", { approve, note: note?.trim() || undefined });
  },
};


