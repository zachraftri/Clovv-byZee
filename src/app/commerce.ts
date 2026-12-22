import type { Order, Transaction } from "./admin/data";
import { apiClient, ApiError } from "../services/apiClient";

export type ProductId = "canva" | "netflix" | "zoom" | "design" | "video";
export type CartItem = {
  id: string;
  productId: ProductId;
  name: string;
  package: string;
  price: number;
  quantity: number;
  rush: boolean;
  paymentType: "LUNAS" | "DP";
  reserved?: boolean;
  details?: string;
  customer?: { name: string; whatsapp: string };
  options?: { accountType: string; duration: number; designer: boolean; serviceIndex: number; slides: number; designCount: number; names: number };
};
export type User = { id: string; name: string; email: string; role?: "customer" | "admin"; whatsapp?: string; address?: string };
export type Promo = { multiPercent: number; multiMinimum: number; paidOrderCount: number | null };
export type Totals = { subtotal: number; discount: number; total: number; due: number; remaining: number; dp: number; percent: number };
export type PaymentStatus = "pending" | "verification" | "paid" | "processing" | "shipped" | "completed" | "cancelled" | "rejected";
export type CheckoutOrder = { id: string; status: PaymentStatus; totals: Totals; paidCartItemIds: string[]; demo?: { fulfillment: string; items: string; outstanding: number; proofAmount: number; date: string; paymentLabel: string; payments: Transaction[]; history: Order["history"] } };
export const DP = 50;
export const FIRST_PURCHASE_PERCENT = 30;
// Offline preview policy; a connected API supplies the published policy and verified order history.
export const previewPromo: Promo = { multiPercent: 10, multiMinimum: 2, paidOrderCount: null };

export const lineAmount = (item: CartItem) => Math.round(item.price * item.quantity * (item.rush ? 1.1 : 1));

export function summarize(items: CartItem[], policy: Promo): Totals {
  const units = items.reduce((sum, item) => sum + item.quantity, 0);
  const percent = Math.max(0, Math.min(30, Math.max(
    items.length && policy.paidOrderCount === 0 ? FIRST_PURCHASE_PERCENT : 0,
    units >= Math.max(2, policy.multiMinimum) ? policy.multiPercent : 0,
  )));
  const subtotal = items.reduce((sum, item) => sum + lineAmount(item), 0);
  const discount = Math.round(subtotal * percent / 100);
  const total = subtotal - discount;
  const serviceTotal = items.filter((item) => item.paymentType === "DP").reduce((sum, item) => sum + lineAmount(item), 0);
  const netService = serviceTotal - (subtotal ? Math.round(discount * serviceTotal / subtotal) : 0);
  const dp = Math.round(netService * DP / 100);
  const remaining = netService - dp;
  return { subtotal, discount, total, due: total - remaining, remaining, dp, percent };
}

export { ApiError } from "../services/apiClient";

export const api = {
  session: () => apiClient.session(),
  register: (data: { name: string; email: string; password: string }) => apiClient.register(data),
  login: (data: { email: string; password: string }) => apiClient.login(data),
  logout: () => apiClient.logout(),
  forgot: (email: string) => apiClient.forgot(email),
  reset: (token: string, password: string) => apiClient.reset(token, password),
  promo: () => apiClient.promo(),
  cart: () => apiClient.cart(),
  saveCart: (items: CartItem[]) => apiClient.saveCart(items),
  createOrder: (items: CartItem[], customer: { name: string; whatsapp: string; address: string }, key: string, source: "cart" | "direct") =>
    apiClient.createOrder({ items, customer, key, source, estimate: summarize(items, previewPromo) }),
  order: (id: string) => apiClient.order(id),
  demoProof: (id: string, simulated = false) => apiClient.submitProof(id, simulated),
  history: () => apiClient.history(),
};
