import {
  demoSession,
  isDemoIdentifier,
  loginDemo,
  loginDemoCustomer,
  logoutDemo,
  registerDemoCustomer,
} from "../app/admin/auth";
import {
  demoCart,
  demoHistory,
  createDemoOrder,
  getDemoOrder,
  saveDemoCart,
  submitDemoProof,
} from "../app/admin/customer-demo";
import type { CartItem, CheckoutOrder, Promo, Totals, User } from "../app/commerce";
import { useMockData } from "./sessionStorage";

export class ApiError extends Error {
  constructor(
    message: string,
    public status = 0,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type RequestOptions = { method?: string; data?: unknown; headers?: HeadersInit };
type OrderInput = {
  items: CartItem[];
  customer: { name: string; whatsapp: string; address: string };
  key: string;
  source: "cart" | "direct";
  estimate?: Totals;
};

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "/api/nexora").replace(/\/+$/, "");

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers = new Headers({ Accept: "application/json" });
  new Headers(options.headers).forEach((value, key) => headers.set(key, value));
  if (options.data !== undefined) headers.set("Content-Type", "application/json");

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`, {
      method: options.method || "GET",
      credentials: "include",
      cache: "no-store",
      headers,
      body: options.data === undefined ? undefined : JSON.stringify(options.data),
    });
  } catch {
    throw new ApiError("Tidak dapat terhubung ke layanan NEXORA.");
  }

  let payload: unknown;
  if (
    response.status !== 204 &&
    response.headers.get("content-type")?.toLowerCase().includes("application/json")
  ) {
    try {
      payload = await response.json();
    } catch {
      throw new ApiError("Layanan NEXORA mengirim respons JSON yang tidak valid.", response.status);
    }
  }
  if (!response.ok) {
    const body = payload && typeof payload === "object" ? (payload as { message?: unknown }) : {};
    const message =
      response.status === 401
        ? typeof body.message === "string"
          ? body.message
          : "Email atau kata sandi salah, atau sesi telah berakhir."
        : response.status === 409
          ? "Email sudah digunakan atau pesanan telah berubah."
          : response.status === 422
            ? typeof body.message === "string"
              ? body.message
              : "Data tidak valid atau tautan reset sudah kedaluwarsa."
            : response.status === 429
              ? "Terlalu banyak percobaan. Silakan coba lagi nanti."
              : typeof body.message === "string"
                ? body.message
                : "Permintaan tidak dapat diproses. Silakan coba lagi.";
    throw new ApiError(message, response.status);
  }
  if (payload === undefined && response.status !== 204) {
    throw new ApiError(
      "Layanan akun dan pesanan belum terhubung. Silakan coba lagi nanti.",
      response.status,
    );
  }
  return payload as T;
}

function requireDemoCustomer() {
  const user = demoSession();
  if (user?.role !== "customer")
    throw new ApiError("Masuk sebagai pelanggan terlebih dahulu.", 401);
  return user;
}

export const apiClient = {
  async session(): Promise<{ user: User }> {
    if (useMockData) {
      const user = demoSession();
      if (!user) throw new ApiError("Sesi telah berakhir. Silakan masuk kembali.", 401);
      return { user };
    }
    return request<{ user: User }>("/auth/session");
  },
  async login(data: { email: string; password: string }): Promise<{ user: User }> {
    if (!useMockData) return request("/auth/login", { method: "POST", data });
    if (isDemoIdentifier(data.email)) {
      const user = loginDemo(data.email, data.password);
      if (!user) throw new ApiError("Email atau kata sandi demo tidak cocok.", 401);
      return { user };
    }
    const user = await loginDemoCustomer(data.email, data.password);
    if (!user)
      throw new ApiError("Email atau kata sandi pelanggan tidak cocok untuk sesi demo ini.", 401);
    return { user };
  },
  async register(data: { name: string; email: string; password: string }): Promise<void> {
    if (!useMockData) return request("/auth/register", { method: "POST", data });
    if (!(await registerDemoCustomer(data.name, data.email, data.password))) {
      throw new ApiError("Email sudah digunakan di sesi demo ini.", 409);
    }
  },
  async logout(): Promise<void> {
    if (!useMockData) return request("/auth/logout", { method: "POST" });
    logoutDemo();
  },
  async forgot(email: string): Promise<void> {
    if (!useMockData) return request("/auth/forgot-password", { method: "POST", data: { email } });
    throw new ApiError("Permintaan reset kata sandi memerlukan layanan email backend.");
  },
  async reset(token: string, password: string): Promise<void> {
    if (!useMockData)
      return request("/auth/reset-password", { method: "POST", data: { token, password } });
    throw new ApiError("Reset kata sandi demo memerlukan layanan email dan token backend.");
  },
  async promo(): Promise<Promo> {
    if (!useMockData) return request<Promo>("/promotions");
    const user = demoSession();
    const paidOrderCount = user?.role === "customer"
      ? demoHistory().filter((order) => ["paid", "processing", "shipped", "completed"].includes(order.status)).length
      : null;
    return { multiPercent: 10, multiMinimum: 2, paidOrderCount };
  },
  async cart(): Promise<CartItem[]> {
    if (!useMockData) return request<CartItem[]>("/cart");
    requireDemoCustomer();
    return demoCart();
  },
  async saveCart(items: CartItem[]): Promise<void> {
    if (!useMockData) return request("/cart", { method: "PUT", data: { items } });
    requireDemoCustomer();
    saveDemoCart(items);
  },
  async createOrder(input: OrderInput): Promise<CheckoutOrder> {
    if (!useMockData) {
      const { estimate: _estimate, ...data } = input;
      return request<CheckoutOrder>("/orders", { method: "POST", data });
    }
    requireDemoCustomer();
    if (!input.estimate) throw new ApiError("Estimasi checkout belum tersedia.");
    return createDemoOrder(input.items, input.estimate, input.customer, input.key, input.source);
  },
  async order(id: string): Promise<CheckoutOrder> {
    if (!useMockData) return request<CheckoutOrder>(`/orders/${encodeURIComponent(id)}`);
    requireDemoCustomer();
    return getDemoOrder(id);
  },
  async history(): Promise<CheckoutOrder[]> {
    if (!useMockData) return request<CheckoutOrder[]>("/orders");
    requireDemoCustomer();
    return demoHistory();
  },
  async submitProof(id: string, simulated: boolean): Promise<CheckoutOrder> {
    if (useMockData) {
      requireDemoCustomer();
      return submitDemoProof(id, simulated);
    }
    if (simulated)
      throw new ApiError("Bukti pembayaran contoh hanya tersedia dalam mode simulasi.");
    const path = `/orders/${encodeURIComponent(id)}`;
    const current = await request<CheckoutOrder>(path);
    if (current.status === "verification") {
      throw new ApiError("Bukti pembayaran pesanan ini sedang menunggu verifikasi.", 409);
    }
    const amount = current.status === "paid" ? current.totals.remaining : current.totals.due;
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw new ApiError("Tidak ada pembayaran yang perlu dicatat.");
    }
    await request(`${path}/payments`, {
      method: "POST",
      data: { paymentRef: `NX-${crypto.randomUUID()}`, amount },
    });
    return request<CheckoutOrder>(path);
  },
};
