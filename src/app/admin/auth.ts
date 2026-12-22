import { localDay } from "./data";
import { getData, updateData } from "./store";
import { readSessionValue, removeSessionValue, writeSessionValue } from "../../services/sessionStorage";

// Browser-only prototype. Do not enter a real password.
export const demoPassword = "NexoraDemo123!";
export const demoAccounts = { admin: "dashboard@nexora.test", customer: "customer@nexora.test" };
type DemoSession = { id: string; name: string; email: string; role: "customer" | "admin"; whatsapp?: string; address?: string };
export const demoCustomerId = "demo-customer";
const customer: DemoSession = { id: demoCustomerId, name: "Pelanggan Demo", email: demoAccounts.customer, role: "customer" };
const admin: DemoSession = { id: "demo-dashboard", name: "Alya Rahman", email: demoAccounts.admin, role: "admin" };
const accounts = [admin, customer];
const key = "nexora-demo-role";
export function demoSession(): DemoSession | null {
  const id = readSessionValue(key);
  if (id === admin.id) return admin;
  const profile = getData().customers.find((item) => item.id === id && (item.demoPasswordHash || item.id === demoCustomerId));
  return profile ? { id: profile.id, name: profile.name, email: profile.email, role: "customer", whatsapp: profile.whatsapp, address: profile.address } : id === customer.id ? customer : null;
}
const findAccount = (identifier: string) => {
  const value = identifier.trim().toLowerCase();
  return accounts.find((account) => account.email === value || account.role === value);
};
export function loginDemo(identifier: string, password: string) {
  const candidate = findAccount(identifier);
  if (password !== demoPassword || !candidate) return null;
  writeSessionValue(key, candidate.id);
  return candidate;
}
export function logoutDemo() { removeSessionValue(key); }
export const isDemoIdentifier = (identifier: string) => Boolean(findAccount(identifier));
const passwordHash = async (id: string, password: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${id}:${password}`))), (byte) => byte.toString(16).padStart(2, "0")).join("");
export async function registerDemoCustomer(name: string, email: string, password: string) {
  const id = crypto.randomUUID();
  const hash = await passwordHash(id, password);
  if (isDemoIdentifier(email) || getData().customers.some((item) => item.email === email)) return false;
  updateData((data) => ({ ...data, customers: [...data.customers, { id, name, email, date: localDay(), demoPasswordHash: hash }] }));
  return true;
}
export async function loginDemoCustomer(email: string, password: string) {
  const profile = getData().customers.find((item) => item.demoPasswordHash && item.email === email);
  if (!profile || profile.demoPasswordHash !== await passwordHash(profile.id, password)) return null;
  writeSessionValue(key, profile.id);
  return demoSession();
}
