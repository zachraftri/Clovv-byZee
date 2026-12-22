import { useSyncExternalStore } from "react";
import { seed, type Data } from "./data";
import { readSessionValue, useMockData, writeSessionValue } from "../../services/sessionStorage";

const key = "nexora-workspace-demo-v1";
function readDemoData(): Data {
  if (!useMockData) return seed;
  try {
    const saved = readSessionValue(key);
    if (!saved) return seed;
    const data = JSON.parse(saved) as Data;
    const legacy: Record<string, Data["orders"][number]["status"]> = { "Sedang dikerjakan": "Diproses", "Akses dikirim": "Dikirim" };
    return { ...data, carts: data.carts ?? {}, orders: data.orders.map((order) => ({ ...order, status: legacy[order.status] ?? order.status })) };
  }
  catch { return seed; }
}
let state = readDemoData();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const getData = () => state;
export function updateData(update: (data: Data) => Data) {
  state = update(state);
  writeSessionValue(key, JSON.stringify(state));
  listeners.forEach((listener) => listener());
}
export function useDemoData() { return useSyncExternalStore(subscribe, getData); }
export const newId = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 7).toUpperCase()}`;
export function upsert<T extends { id: string }>(items: T[], record: T) {
  return items.some((item) => item.id === record.id) ? items.map((item) => item.id === record.id ? record : item) : [record, ...items];
}
