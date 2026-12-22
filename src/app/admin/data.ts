import type { CartItem, Totals } from "../commerce";

export const categories = ["App Premium", "Jasa Desain", "Jasa Edit Video"] as const;
export const statuses = ["Menunggu pembayaran", "Menunggu verifikasi", "Pembayaran terverifikasi", "Diproses", "Dikirim", "Selesai", "Pembayaran ditolak", "Dibatalkan"] as const;
export const sections = [
  ["dashboard", "Dashboard", "Menu utama", "grid"],
  ["orders", "Pesanan", "Menu utama", "bag"],
  ["products", "Produk & Layanan", "Menu utama", "box"],
  ["customers", "Pelanggan", "Menu utama", "people"],
  ["promotions", "Promo & Diskon", "Menu utama", "tag"],
  ["finance", "Keuangan", "Keuangan", "wallet"],
  ["reports", "Laporan Penjualan", "Keuangan", "chart"],
  ["transactions", "Riwayat Transaksi", "Keuangan", "activity"],
  ["settings", "Pengaturan Website", "Pengaturan", "settings"],
] as const;
export type Section = (typeof sections)[number][0];
export type Category = (typeof categories)[number];
export type Status = (typeof statuses)[number];
export type Product = { id: string; name: string; category: Category; price: number; cost: number; description: string; image: string; packages: string; available: boolean; active: boolean };
export type Customer = { id: string; name: string; email: string; date: string; whatsapp?: string; address?: string; demoPasswordHash?: string };
export type Order = { id: string; customerId: string; date: string; status: Status; lines: { productId: string; name: string; category: Category; quantity: number; price: number; cost: number; package?: string; details?: string }[]; discount: number; dp: number; history: { date: string; message: string }[]; demoCartIds?: string[]; demoTotals?: Totals; contact?: { whatsapp: string; address: string } };
export type Transaction = { id: string; orderId: string; date: string; amount: number; status: "Terverifikasi" | "Menunggu verifikasi" | "Ditolak" | "Dibatalkan"; method: string; verifiedOn?: string; reviewedBy?: string; reference?: string };
export type Entry = { id: string; name: string; date: string; type: "Pemasukan" | "Pengeluaran"; amount: number; category: "Penyesuaian" | "Operasional" | "Modal tambahan" };
export type Promotion = { id: string; name: string; kind: "Pembelian pertama" | "Multi-produk"; percent: number; minimum: number; from: string; to: string; terms: string; active: boolean };
export type Settings = { brand: string; logo: string; email: string; whatsapp: string; payment: string; dp: number; description: string };
export type Data = { products: Product[]; customers: Customer[]; orders: Order[]; transactions: Transaction[]; entries: Entry[]; promotions: Promotion[]; settings: Settings; carts: Record<string, CartItem[]> };

export function localDay(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function daysAgo(days: number) { const date = new Date(); date.setDate(date.getDate() - days); return localDay(date); }

const products: Product[] = [
  { id: "canva", name: "Canva Premium", category: categories[0], price: 30000, cost: 9500, image: "/assets/canva.jpeg", packages: "1 hari, 1 bulan, 1 tahun", description: "Akses desain dan produksi konten.", available: true, active: true },
  { id: "netflix", name: "Netflix Premium", category: categories[0], price: 28000, cost: 13500, image: "/assets/netflix.jpeg", packages: "1P1U, 1P2U", description: "Pilihan profil dan durasi fleksibel.", available: true, active: true },
  { id: "zoom", name: "Zoom Pro", category: categories[0], price: 30000, cost: 8500, image: "/assets/zoom.jpeg", packages: "1 hari, 7 hari, 1 bulan", description: "Akses untuk rapat dan kelas daring.", available: true, active: true },
  { id: "design", name: "Jasa Desain Grafis", category: categories[1], price: 130000, cost: 44000, image: "/assets/design.jpeg", packages: "Feed, carousel, poster, banner", description: "Desain sesuai konsep dan brief pelanggan.", available: true, active: true },
  { id: "video", name: "Jasa Edit Video", category: categories[2], price: 95000, cost: 27000, image: "/assets/video.jpeg", packages: "2–3 menit, 4–5 menit, 6–7 menit", description: "Penyuntingan video untuk kebutuhan digital.", available: true, active: true },
];
const customers: Customer[] = ["Nabila Putri", "Raka Pratama", "Dinda Maharani", "Arief Nugraha", "Shafa Anindya", "Rizky Akbar", "Maya Prameswari", "Fajar Ramadhan", "Intan Ayu", "Bima Maulana", "Rani Amelia", "Hana Salsabila"].map((name, i) => ({
  id: `C-${i + 1}`, name, email: `${name.toLowerCase().replace(" ", ".")}@example.test`, date: daysAgo(22 + i * 11),
}));
const orders: Order[] = Array.from({ length: 78 }, (_, i) => {
  const product = products[[3, 0, 4, 0, 1, 3, 2][i % 7]];
  const quantity = i < 4 ? 1 : 1 + i % 4;
  const date = daysAgo(i < 58 ? Math.floor(i / 2) : 31 + (i - 58) * 5);
  const status: Status = i < 7 ? statuses[[1, 3, 4, 0, 2, 5, 7][i]] : i % 11 === 0 ? statuses[3] : statuses[5];
  return { id: `NX-${(1086 - i).toString()}`, customerId: customers[i % customers.length].id, date, status,
    lines: [{ productId: product.id, name: product.name, category: product.category, quantity, price: product.price, cost: product.cost }],
    discount: i % 9 === 0 ? 30 : i % 5 === 0 ? 10 : 0, dp: 50,
    history: [{ date, message: "Pesanan dibuat" }, ...(status !== statuses[0] ? [{ date, message: status }] : [])],
  };
});
const transactions: Transaction[] = orders.flatMap((order, i) => {
  if (order.status === statuses[0] || order.status === "Dibatalkan") return [];
  const line = order.lines[0];
  const net = Math.round(line.price * line.quantity * (100 - order.discount) / 100);
  return [{ id: `TRX-${2100 - i}`, orderId: order.id, date: order.date,
    amount: line.category !== categories[0] && order.status !== statuses[5] ? Math.round(net / 2) : net,
    method: "QRIS", status: order.status === statuses[1] ? "Menunggu verifikasi" : "Terverifikasi" }];
});
export const seed: Data = {
  products, customers, orders, transactions, carts: {},
  entries: [
    { id: "E-01", name: "Langganan alat kerja", date: daysAgo(1), amount: 179000, type: "Pengeluaran", category: "Operasional" },
    { id: "E-02", name: "Biaya kampanye promosi", date: daysAgo(4), amount: 245000, type: "Pengeluaran", category: "Operasional" },
    { id: "E-03", name: "Lisensi aset visual", date: daysAgo(6), amount: 125000, type: "Pengeluaran", category: "Modal tambahan" },
    { id: "E-04", name: "Pendapatan tambahan studio", date: daysAgo(8), amount: 160000, type: "Pemasukan", category: "Penyesuaian" },
  ],
  promotions: [
    { id: "P-01", name: "Pembelian pertama", kind: "Pembelian pertama", percent: 30, minimum: 1, from: daysAgo(30), to: daysAgo(-90), terms: "Untuk pesanan pertama; tidak dapat digabung dengan promo lain.", active: true },
    { id: "P-02", name: "Belanja lebih hemat", kind: "Multi-produk", percent: 10, minimum: 2, from: daysAgo(14), to: daysAgo(-30), terms: "Minimal dua unit pada satu pesanan.", active: true },
  ],
  settings: { brand: "NEXORA", logo: "", email: "halo@nexora.test", whatsapp: "", payment: "QRIS · verifikasi manual", dp: 50, description: "Aplikasi premium dan layanan kreatif untuk kebutuhan digital Anda." },
};
