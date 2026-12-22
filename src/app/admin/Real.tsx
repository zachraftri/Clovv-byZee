import { useCallback, useEffect, useState, type FormEvent } from "react";
import { adminApi, type AdminCustomer, type AdminExpense, type AdminFinanceSummary, type AdminOrder, type AdminTransaction } from "../../services/adminApi";
import { categories, localDay, type Customer, type Data, type Order, type Status, statuses } from "./data";
import { changeStatus, dateText, money, nextStatuses, orderTotals, reviewPayment, verifiedPayment, within, type Range } from "./model";
import { getData, newId, updateData } from "./store";
import { Ranking, Stat, useRange } from "./Overview";
import { control, Dialog, PageTitle, Pill, primary, Search, secondary, Table } from "./ui";
import { downloadSalesWorkbook } from "./excel";

const plainNumber = (value: number) => new Intl.NumberFormat("id-ID").format(value);
const orderStatusLabels: Record<string, string> = {
  pending: "Menunggu pembayaran",
  verification: "Menunggu verifikasi",
  paid: "Pembayaran terverifikasi",
  processing: "Diproses",
  shipped: "Dikirim",
  completed: "Selesai",
  cancelled: "Dibatalkan",
  rejected: "Pembayaran ditolak",
};

type DataState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "success"; data: Data };

function useAdminData() {
  const [state, setState] = useState<DataState>({ status: "loading" });

  const reload = useCallback(() => {
    try {
      setState({ status: "success", data: getData() });
    } catch (error) {
      setState({
        status: "error",
        message: error instanceof Error ? error.message : "Data admin tidak dapat dimuat.",
      });
    }
  }, []);

  useEffect(reload, [reload]);

  return { state, reload };
}

function DataMessage({ state }: { state: Exclude<DataState, { status: "success" }> }) {
  if (state.status === "loading") {
    return <p className="rounded-2xl border border-[#e1e5de] bg-white p-7 text-center text-sm text-[#515b50]" role="status">Memuat data...</p>;
  }
  return <p className="rounded-2xl border border-red-200 bg-white p-7 text-center text-sm text-red-800" role="alert">{state.message}</p>;
}

function matches(query: string, ...terms: string[]) {
  return terms.join(" ").toLowerCase().includes(query.trim().toLowerCase());
}

export function RealOrders() {
  const { state, reload } = useAdminData();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [selectedId, setSelectedId] = useState("");

  if (state.status !== "success") {
    return <><PageTitle marker="Operasional" title="Pesanan" description="Tinjau pesanan pelanggan dan status pembayarannya." /><DataMessage state={state} /></>;
  }

  const { data } = state;
  const customerName = (customerId: string) => data.customers.find((customer) => customer.id === customerId)?.name ?? "—";
  const selectedOrder = data.orders.find((order) => order.id === selectedId);
  const customer = (customerId: string) => data.customers.find((item) => item.id === customerId);
  const statusChoices = selectedOrder ? [selectedOrder.status, ...nextStatuses(data, selectedOrder)] : [];
  const visibleOrders = data.orders.filter((order) =>
    (!filter || order.status === filter) &&
    matches(query, order.id, customerName(order.customerId), ...order.lines.map((line) => line.name)),
  );

  return <>
    <PageTitle marker="Operasional" title="Pesanan" description="Pesanan pelanggan dan status pembayarannya." />
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <Search value={query} set={setQuery} placeholder="Cari ID, pelanggan, atau produk" />
      <select aria-label="Status pesanan" className={control} value={filter} onChange={(event) => setFilter(event.target.value)}>
        <option value="">Semua status</option>
        {statuses.map((status) => <option key={status}>{status}</option>)}
      </select>
    </div>
    <Table
      label="Daftar pesanan"
      headings={["Pesanan", "Pelanggan", "Produk", "Total", "Status", "Tindakan"]}
      empty={data.orders.length ? "Tidak ada data yang cocok." : "Belum ada data pesanan."}
      rows={visibleOrders.map((order) => [
        <><b className="break-all">{order.id}</b><p className="text-[#515b50]">{dateText(order.date)}</p></>,
        customerName(order.customerId),
        order.lines.map((line) => line.name).join(", "),
        money(orderTotals(order).net),
        <Pill>{order.status}</Pill>,
        <button type="button" className="min-h-11 rounded-lg border border-[#d8ded6] bg-white px-3 py-2 text-sm font-bold hover:bg-[#f2f4f1]" onClick={() => setSelectedId(order.id)}>Detail</button>,
      ])}
    />
    {selectedOrder && <RealOrderDetails
      key={selectedId}
      order={selectedOrder}
      data={data}
      person={customer(selectedOrder.customerId)}
      choices={statusChoices}
      close={() => setSelectedId("")}
      reload={reload}
    />}
  </>;
}

function RealOrderDetails({ order, data, person, choices, close, reload }: {
  order: Order;
  data: Data;
  person?: Customer;
  choices: Status[];
  close: () => void;
  reload: () => void;
}) {
  const transactions = data.transactions.filter((transaction) => transaction.orderId === order.id);
  const paid = verifiedPayment(data, order.id);
  const summary = orderTotals(order, paid);
  const hasService = order.lines.some((line) => line.category !== categories[0]);
  const pending = transactions.some((transaction) => transaction.status === "Menunggu verifikasi");
  const [status, setStatus] = useState(order.status);
  const [amount, setAmount] = useState(0);
  const [references, setReferences] = useState<Record<string, string>>({});
  const selectedStatus = choices.includes(status) ? status : order.status;
  const reviewer = "Admin";

  function review(id: string, approve: boolean) {
    const reference = references[id]?.trim() ?? "";
    updateData((current) => reviewPayment(current, id, approve, reviewer, reference));
    reload();
  }

  return <Dialog title={`Pesanan ${order.id}`} close={close}>
    <div className="flex flex-wrap justify-between gap-3"><div><b>{person?.name ?? "Pelanggan"}</b><p className="text-sm text-[#515b50]">{dateText(order.date)}</p></div><Pill>{order.status}</Pill></div>
    {order.contact && <div className="mt-3 space-y-1 text-sm"><p><b>WhatsApp:</b> {order.contact.whatsapp}</p><p className="break-words"><b>Alamat:</b> {order.contact.address || "Tidak diisi · pengiriman digital"}</p></div>}
    <ul className="my-4 space-y-2 rounded-xl bg-[#f5f7f4] p-4">{order.lines.map((line, index) => <li key={`${line.productId}-${index}`} className="flex justify-between gap-2 text-sm"><span>{line.name} × {line.quantity}{line.package && <span className="block">{line.package}</span>}{line.details && <span className="block break-words">{line.details}</span>}</span><b>{money(line.price * line.quantity)}</b></li>)}</ul>
    <dl className="space-y-2 text-sm">{[["Diskon", summary.discount], ["Total pesanan", summary.net], ...(hasService ? [[`DP jasa (${order.dp}%)`, summary.dp]] : []), ["Pembayaran awal (aplikasi + DP jasa)", summary.due], ["Terverifikasi", paid], ["Sisa pembayaran", summary.remaining]].map(([label, value]) => <div key={label} className="flex justify-between gap-3"><dt>{label}</dt><dd className="font-extrabold">{money(Number(value))}</dd></div>)}</dl>
    <form className="mt-5 flex flex-wrap items-end gap-2 border-t border-black/10 pt-4" onSubmit={(event) => {
      event.preventDefault();
      if (selectedStatus !== order.status) {
        updateData((current) => changeStatus(current, order.id, selectedStatus));
        reload();
      }
    }}>
      <label className="grid flex-1 gap-1.5 text-sm font-bold">Status pesanan<select value={selectedStatus} className={control} onChange={(event) => setStatus(event.target.value as Status)}>{choices.map((choice) => <option key={choice}>{choice}</option>)}</select></label><button className={secondary} disabled={selectedStatus === order.status}>Ubah status</button>
    </form>
    {order.status === "Diproses" && summary.remaining > 0 && <p className="mt-2 text-sm">Lunasi sisa tagihan sebelum pesanan ditandai Dikirim. Untuk produk digital, Dikirim berarti akses atau hasil sudah diserahkan.</p>}
    <h3 className="mb-2 mt-5 font-extrabold">Bukti pembayaran simulasi</h3>
    {transactions.length ? transactions.map((transaction) => <div key={transaction.id} className="mb-2 rounded-xl border border-black/10 p-3 text-sm"><div className="flex flex-wrap justify-between gap-2"><b>{transaction.id} · {money(transaction.amount)}</b><Pill>{transaction.status}</Pill></div><p className="mt-1 text-[#515b50]">{transaction.method} · {dateText(transaction.date)}</p>
      {transaction.reference && <p className="mt-2 break-words">Catatan: {transaction.reference}</p>}
      {transaction.reviewedBy && <p className="mt-1 break-words">Ditinjau oleh {transaction.reviewedBy}</p>}
      {transaction.status === "Menunggu verifikasi" && !["Dibatalkan", "Selesai"].includes(order.status) && <div className="mt-3 space-y-2">{transaction.method.includes("WhatsApp") && <p className="break-words">Cocokkan lampiran di chat WhatsApp dengan ID <b className="break-all">{order.id}</b> dan nominal transaksi. Lampiran tidak disalin ke dasbor.</p>}<label className="grid gap-1 font-bold">Referensi atau alasan penolakan<input value={references[transaction.id] ?? ""} maxLength={180} onChange={(event) => setReferences({ ...references, [transaction.id]: event.target.value })} className={control} /></label><div className="flex flex-wrap gap-2"><button className={primary} disabled={transaction.amount > summary.remaining || transaction.method.includes("WhatsApp") && !references[transaction.id]?.trim()} onClick={() => review(transaction.id, true)}>Verifikasi</button><button className={secondary} onClick={() => review(transaction.id, false)}>Tolak</button></div></div>}</div>) : <p className="text-sm text-[#515b50]">Belum ada pengajuan bukti untuk pesanan ini.</p>}
    {!order.demoTotals && !pending && summary.remaining > 0 && order.status !== "Dibatalkan" && <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(event) => {
      event.preventDefault();
      const value = amount || Math.min(summary.remaining, paid ? summary.remaining : summary.due);
      if (!value || value > summary.remaining) return;
      updateData((current) => ({
        ...current,
        orders: current.orders.map((item) => item.id === order.id && ["Menunggu pembayaran", "Pembayaran ditolak"].includes(item.status)
          ? { ...item, status: "Menunggu verifikasi", history: [{ date: localDay(), message: "Bukti contoh dicatat" }, ...item.history] }
          : item),
        transactions: [{ id: newId("TRX"), orderId: order.id, date: localDay(), amount: value, status: "Menunggu verifikasi", method: "QRIS" }, ...current.transactions],
      }));
      setAmount(0);
      reload();
    }}><label className="grid gap-1 text-sm font-bold">Nominal (Rp)<input type="number" min={1} max={summary.remaining} value={amount || ""} placeholder={String(Math.min(summary.remaining, paid ? summary.remaining : summary.due))} onChange={(event) => setAmount(Number(event.target.value))} className={control} /></label><button className={secondary}>Catat bukti contoh</button></form>}
    <h3 className="mb-2 mt-5 font-extrabold">Riwayat status</h3><ol className="space-y-2 text-sm text-[#515b50]">{order.history.map((item, index) => <li key={index}>{dateText(item.date)} · {item.message}</li>)}</ol>
  </Dialog>;
}

type ReportingData = { orders: AdminOrder[]; customers: AdminCustomer[]; summary: AdminFinanceSummary; transactions: AdminTransaction[]; expenses: AdminExpense[] };
type ReportingState = { status: "loading" } | { status: "error"; message: string } | { status: "success"; data: ReportingData };

function useReportingData(range: Range) {
  const [state, setState] = useState<ReportingState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setState({ status: "loading" });
    Promise.all([adminApi.orders(), adminApi.customers(), adminApi.financeSummary(range.from, range.to), adminApi.transactions(range.from, range.to), adminApi.expenses(range.from, range.to)])
      .then(([orders, customers, summary, transactions, expenses]) => {
        if (active) setState({ status: "success", data: { orders, customers, summary, transactions, expenses } });
      })
      .catch((reason: unknown) => {
        if (active) setState({ status: "error", message: reason instanceof Error ? reason.message : "Data laporan tidak dapat dimuat." });
      });
    const refresh = () => setAttempt((value) => value + 1);
    window.addEventListener("nexora:data-updated", refresh);
    return () => {
      active = false;
      window.removeEventListener("nexora:data-updated", refresh);
    };
  }, [range.from, range.to, attempt]);
  return state;
}

function ReportMessage({ state }: { state: Exclude<ReportingState, { status: "success" }> }) {
  return state.status === "loading"
    ? <p className="rounded-2xl border border-[#e1e5de] bg-white p-7 text-center text-sm text-[#515b50]" role="status">Memuat data akun...</p>
    : <p className="rounded-2xl border border-red-200 bg-white p-7 text-center text-sm text-red-800" role="alert">{state.message}</p>;
}

function orderDate(order: AdminOrder) {
  return order.createdAt.slice(0, 10);
}

function verifiedPayments(transactions: AdminTransaction[], range: Range) {
  return transactions.filter((transaction) => transaction.status === "verified" && transaction.type !== "refund" && transaction.verifiedAt && within(transaction.verifiedAt.slice(0, 10), range));
}

function groupStart(date: string, group: string) {
  const value = new Date(`${date}T12:00:00Z`);
  if (group === "year") value.setUTCMonth(0, 1);
  else if (group === "month") value.setUTCDate(1);
  else if (group === "week") value.setUTCDate(value.getUTCDate() - ((value.getUTCDay() + 6) % 7));
  return value.toISOString().slice(0, 10);
}

type SalesPoint = { from: string; to: string; sales: number; expenses: number; profit: number; orders: number };

function firstVerifiedDate(order: AdminOrder) {
  const dates = order.payments
    .filter((payment) => payment.status === "verified")
    .map((payment) => (payment.verifiedAt ?? payment.createdAt).slice(0, 10))
    .sort();
  return dates[0] ?? null;
}

function salesMetrics(data: ReportingData, range: Range) {
  const orders = data.orders.filter((order) => within(orderDate(order), range));
  const transactions = data.transactions.filter((payment) =>
    payment.status === "verified" && payment.verifiedAt && within(payment.verifiedAt.slice(0, 10), range),
  );
  const sales = transactions.reduce((sum, payment) => sum + (payment.type === "refund" ? -payment.amount : payment.amount), 0);
  const entries = data.expenses.filter((entry) => within(entry.date, range));
  const expenses = entries.filter((entry) => entry.type === "expense").reduce((sum, entry) => sum + entry.amount, 0);
  const income = entries.filter((entry) => entry.type === "income").reduce((sum, entry) => sum + entry.amount, 0);
  const capitalOrders = data.orders.filter((order) => {
    const paidDate = firstVerifiedDate(order);
    return order.status !== "cancelled" && paidDate !== null && within(paidDate, range);
  });
  const capital = capitalOrders.reduce((sum, order) =>
    sum + order.items.reduce((cost, item) => cost + item.unitCost * item.quantity, 0), 0);
  const paidOrders = orders.filter((order) =>
    order.status !== "cancelled" && order.payments.some((payment) => payment.status === "verified"),
  );
  const rank = (counts: Map<string, number>) => [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const products = new Map<string, number>();
  const categories = new Map<string, number>();
  paidOrders.forEach((order) => order.items.forEach((item) => {
    products.set(item.name, (products.get(item.name) ?? 0) + item.quantity);
    const category = item.category || "Lainnya";
    categories.set(category, (categories.get(category) ?? 0) + item.quantity);
  }));
  return {
    orders,
    sales,
    expenses,
    profit: sales + income - expenses - capital,
    products: rank(products),
    categories: rank(categories),
  };
}

function periodEnd(start: string, group: string) {
  const date = new Date(`${start}T12:00:00Z`);
  if (group === "week") date.setUTCDate(date.getUTCDate() + 6);
  else if (group === "month") date.setUTCMonth(date.getUTCMonth() + 1, 0);
  else if (group === "year") date.setUTCMonth(11, 31);
  return date.toISOString().slice(0, 10);
}

function addDay(value: string) {
  const date = new Date(`${value}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

function salesTimeline(data: ReportingData, range: Range, group: string): SalesPoint[] {
  const points: SalesPoint[] = [];
  for (let cursor = range.from; cursor <= range.to;) {
    const key = groupStart(cursor, group);
    const end = periodEnd(key, group);
    const inPeriod = (date: string) => within(date, range) && groupStart(date, group) === key;
    const transactions = data.transactions.filter((payment) =>
      payment.status === "verified" && payment.verifiedAt && inPeriod(payment.verifiedAt.slice(0, 10)),
    );
    const sales = transactions.reduce((sum, payment) => sum + (payment.type === "refund" ? -payment.amount : payment.amount), 0);
    const entries = data.expenses.filter((entry) => inPeriod(entry.date));
    const expenses = entries.filter((entry) => entry.type === "expense").reduce((sum, entry) => sum + entry.amount, 0);
    const income = entries.filter((entry) => entry.type === "income").reduce((sum, entry) => sum + entry.amount, 0);
    const capital = data.orders.filter((order) => {
      const paidDate = firstVerifiedDate(order);
      return order.status !== "cancelled" && paidDate !== null && inPeriod(paidDate);
    }).reduce((sum, order) =>
      sum + order.items.reduce((cost, item) => cost + item.unitCost * item.quantity, 0), 0);
    const periodOrders = data.orders.filter((order) => inPeriod(orderDate(order)));
    points.push({
      from: cursor,
      to: end < range.to ? end : range.to,
      sales,
      expenses,
      profit: sales + income - expenses - capital,
      orders: periodOrders.length,
    });
    cursor = addDay(end);
  }
  return points;
}

function trendGroup(range: Range) {
  const from = new Date(`${range.from}T12:00:00Z`).getTime();
  const to = new Date(`${range.to}T12:00:00Z`).getTime();
  const days = Math.round((to - from) / 86_400_000) + 1;
  return days <= 14 ? "day" : days <= 120 ? "week" : "month";
}

function RemoteTrend({ points }: { points: SalesPoint[] }) {
  const highest = Math.max(1000, ...points.flatMap((point) => [point.sales, point.profit]));
  const lowest = Math.min(0, ...points.map((point) => point.profit));
  const peak = Math.ceil(highest / 4000) * 4000;
  const y = (amount: number) => 14 + (peak - amount) / (peak - lowest) * 142;
  const x = (index: number) => 57 + index * (516 / Math.max(points.length - 1, 1)) + (points.length === 1 ? 258 : 0);
  const line = (key: "sales" | "profit") => points.map((point, index) => `${x(index)},${y(point[key])}`).join(" ");
  const compact = (amount: number) => new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 }).format(amount);
  return <article className="min-w-0 overflow-hidden rounded-2xl border border-[#e1e5de] bg-white p-5">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-extrabold">Tren penjualan & profit</h2><p className="mt-1 text-sm text-[#515b50]">Penjualan dan profit bersih per periode</p></div><div className="flex flex-wrap gap-3 text-sm font-semibold text-[#485447]"><span className="flex items-center gap-2"><i className="size-2.5 rounded-full bg-[#246f3b]" />Penjualan</span><span className="flex items-center gap-2"><i className="size-2.5 rounded-full bg-[#ad4c83]" />Profit</span></div></div>
    {!points.length ? <p className="mt-4 text-sm text-[#515b50]">Belum ada data pada periode ini.</p> : <>
      <div className="mt-4 overflow-x-auto"><svg viewBox="0 0 600 185" role="img" aria-label="Grafik tren penjualan dan profit bersih" className="min-w-[430px] w-full">
        {Array.from({ length: 5 }, (_, index) => {
          const amount = peak - (peak - lowest) * index / 4;
          return <g key={index}><line x1="52" x2="586" y1={y(amount)} y2={y(amount)} stroke="#e1e8e0" strokeDasharray="4 5" /><text x="43" y={y(amount) + 4} fontSize="12" fill="#515b50" textAnchor="end">{compact(amount)}</text></g>;
        })}
        <polyline points={line("sales")} fill="none" stroke="#246f3b" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /><polyline points={line("profit")} fill="none" stroke="#ad4c83" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {points.map((point, index) => <g key={`${point.from}-${point.to}`}><circle cx={x(index)} cy={y(point.sales)} r="4" fill="white" stroke="#246f3b" strokeWidth="2"><title>{dateText(point.from)}: penjualan {money(point.sales)}</title></circle><circle cx={x(index)} cy={y(point.profit)} r="3.5" fill="white" stroke="#ad4c83" strokeWidth="2"><title>{dateText(point.from)}: profit {money(point.profit)}</title></circle><text x={x(index)} y="179" fontSize="12" fill="#515b50" textAnchor="middle">{new Date(`${point.from}T12:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short" })}</text></g>)}
      </svg></div>
      <details className="mt-1 text-sm text-[#515b50]"><summary className="flex min-h-11 w-fit items-center font-bold">Lihat angka grafik</summary><ul className="space-y-2">{points.map((point) => <li key={`${point.from}-${point.to}`}>{dateText(point.from)} – {dateText(point.to)}: penjualan {money(point.sales)}, profit {money(point.profit)}</li>)}</ul></details>
    </>}
  </article>;
}

export function RealFinance() {
  const { range, filter } = useRange();
  const state = useReportingData(range);
  const [editing, setEditing] = useState<AdminExpense | "new" | null>(null);
  const [removing, setRemoving] = useState<AdminExpense | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (state.status !== "success") return <><PageTitle marker="Arus kas" title="Keuangan" description="Pantau pemasukan terverifikasi, pengeluaran, dan arus kas dari transaksi akun." /><div className="mb-4">{filter}</div><ReportMessage state={state} /></>;
  const { transactions, summary, expenses } = state.data;
  const payments = verifiedPayments(transactions, range);
  const sales = summary.revenue - summary.refunds;
  const stats: { label: string; value: number; note: string; icon: string }[] = [
    { label: "Pemasukan terverifikasi", value: sales, note: "Pembayaran pelanggan dikurangi pengembalian", icon: "wallet" },
    { label: "Transaksi terverifikasi", value: payments.length, note: "Pembayaran yang sudah diverifikasi", icon: "check" },
    { label: "Pengeluaran", value: summary.expenses, note: "Biaya yang tercatat di backend", icon: "settings" },
    { label: "Pemasukan manual", value: summary.cashAdjustments, note: "Pemasukan yang dicatat admin", icon: "chart" },
    { label: "Arus kas bersih", value: summary.net, note: "Pemasukan dikurangi pengeluaran dan refund", icon: "wallet" },
  ];
  async function saveExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || busy) return;
    const form = new FormData(event.currentTarget);
    const amount = Number(form.get("amount"));
    const typeValue = form.get("type");
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      setError("Masukkan nominal catatan yang valid.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await adminApi.saveExpense({
        description: String(form.get("description") ?? "").trim(),
        amount,
        date: String(form.get("date") ?? ""),
        category: String(form.get("category") ?? ""),
        type: typeValue === "income" ? "income" : "expense",
      }, editing === "new" ? undefined : editing.id);
      setEditing(null);
      window.dispatchEvent(new Event("nexora:data-updated"));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Catatan keuangan tidak dapat disimpan.");
    } finally {
      setBusy(false);
    }
  }
  async function deleteExpense() {
    if (!removing || busy) return;
    setBusy(true);
    setError("");
    try {
      await adminApi.deleteExpense(removing.id);
      setRemoving(null);
      window.dispatchEvent(new Event("nexora:data-updated"));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Catatan keuangan tidak dapat dihapus.");
    } finally {
      setBusy(false);
    }
  }
  return <>
    <PageTitle marker="Arus kas" title="Keuangan" description="Pantau pembayaran terverifikasi dan catat pemasukan atau pengeluaran usaha." action={<button className={primary} onClick={() => { setError(""); setEditing("new"); }}><span aria-hidden="true">+</span> Catat keuangan</button>} />
    <div className="mb-4">{filter}</div>
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3">{stats.map((stat) => <Stat key={stat.label} label={stat.label} value={plainNumber(stat.value)} note={stat.note} icon={stat.icon} />)}</div>
    <h2 className="mb-3 mt-6 text-lg font-extrabold">Riwayat pemasukan terverifikasi</h2>
    <Table label="Riwayat pemasukan terverifikasi" headings={["Tanggal verifikasi", "ID transaksi", "Pesanan", "Pelanggan", "Nominal"]}
      empty={state.data.transactions.length ? "Belum ada pemasukan terverifikasi pada periode ini." : "Belum ada transaksi."}
      rows={payments.sort((a, b) => (b.verifiedAt ?? "").localeCompare(a.verifiedAt ?? "")).map((payment) => [dateText(payment.verifiedAt!.slice(0, 10)), <b>{payment.ref}</b>, payment.orderId, payment.customerName, plainNumber(payment.amount)])} />
    <h2 className="mb-3 mt-6 text-lg font-extrabold">Catatan keuangan</h2>
    <Table label="Catatan keuangan" headings={["Tanggal", "Keterangan", "Jenis", "Kategori", "Nominal", "Tindakan"]} empty="Belum ada catatan keuangan pada periode ini."
      rows={expenses.map((entry) => [dateText(entry.date), <b>{entry.description}</b>, <Pill>{entry.type === "income" ? "Pemasukan" : "Pengeluaran"}</Pill>, entry.category, plainNumber(entry.amount), <div className="flex gap-2"><button className={secondary} onClick={() => { setError(""); setEditing(entry); }}>Ubah</button><button className={secondary} onClick={() => { setError(""); setRemoving(entry); }}>Hapus</button></div>])} />
    {editing && <Dialog title={editing === "new" ? "Catat keuangan" : "Ubah catatan keuangan"} close={() => { if (!busy) setEditing(null); }}>
      <form className="grid gap-4" onSubmit={saveExpense}>
        <label className="grid gap-2 text-sm font-bold">Keterangan<input name="description" className={control} maxLength={160} required defaultValue={editing === "new" ? "" : editing.description} /></label>
        <label className="grid gap-2 text-sm font-bold">Tanggal<input name="date" type="date" className={control} required defaultValue={editing === "new" ? localDay() : editing.date} /></label>
        <label className="grid gap-2 text-sm font-bold">Jenis<select name="type" className={control} required defaultValue={editing === "new" ? "expense" : editing.type}><option value="income">Pemasukan</option><option value="expense">Pengeluaran</option></select></label>
        <label className="grid gap-2 text-sm font-bold">Kategori<input name="category" className={control} maxLength={60} required defaultValue={editing === "new" ? "Operasional" : editing.category} /></label>
        <label className="grid gap-2 text-sm font-bold">Nominal<input name="amount" type="number" min={1} step={1} className={control} required defaultValue={editing === "new" ? "" : editing.amount} /></label>
        {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
        <button className={primary} disabled={busy}>{busy ? "Menyimpan..." : "Simpan catatan"}</button>
      </form>
    </Dialog>}
    {removing && <Dialog title="Hapus catatan keuangan?" close={() => { if (!busy) setRemoving(null); }}>
      <p className="text-sm">Catatan “{removing.description}” akan dihapus.</p>
      {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
      <div className="mt-5 flex justify-end gap-2"><button className={secondary} disabled={busy} onClick={() => setRemoving(null)}>Batal</button><button className={primary} disabled={busy} onClick={() => void deleteExpense()}>{busy ? "Menghapus..." : "Hapus"}</button></div>
    </Dialog>}
  </>;
}

export function RealDashboard({ name }: { name: string }) {
  const { range, filter } = useRange();
  const state = useReportingData(range);
  if (state.status !== "success") return <><PageTitle marker="Ringkasan bisnis" title="Dashboard" description="Kinerja toko dan aktivitas pembayaran dari akun pelanggan." action={filter} /><ReportMessage state={state} /></>;
  const { customers, transactions } = state.data;
  const metrics = salesMetrics(state.data, range);
  const points = salesTimeline(state.data, range, trendGroup(range));
  const payments = transactions;
  return <>
    <PageTitle marker="Ringkasan bisnis" title="Dashboard" description="Kinerja toko dan aktivitas pembayaran dari akun pelanggan." action={filter} />
    <div className="mb-4 rounded-2xl border border-[#ecdce5] bg-[#fff0f8] p-5"><p className="text-sm font-bold text-[#693b56]">Ruang kerja NEXORA</p><p className="mt-1 text-lg font-extrabold">Selamat datang, {name}.</p><p className="mt-1 text-sm text-[#57384a]">Data pesanan, pelanggan, dan pembayaran akun terhubung.</p></div>
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
      <Stat label="Total penjualan" value={money(metrics.sales)} note="Pembayaran terverifikasi setelah pengembalian" icon="wallet" />
      <Stat label="Profit bersih" value={money(metrics.profit)} note="Penjualan + pemasukan manual dikurangi modal dan pengeluaran" icon="chart" />
      <Stat label="Total pesanan" value={metrics.orders.length} note="Dibuat pada periode ini" icon="bag" />
      <Stat label="Menunggu verifikasi" value={payments.filter((payment) => payment.status === "pending").length} note="Pembayaran menunggu tindakan admin" icon="clock" />
      <Stat label="Pesanan selesai" value={metrics.orders.filter((order) => order.status === "completed").length} note="Pesanan selesai pada periode ini" icon="check" />
      <Stat label="Total pelanggan" value={customers.length} note="Akun pelanggan terdaftar" icon="people" />
    </div>
    <div className="mt-5 grid gap-4 lg:grid-cols-2">
      <RemoteTrend points={points} />
      <Ranking title="Produk terlaris" subtitle="Unit pada pesanan terbayar di periode ini" items={metrics.products} />
    </div>
    <div className="mt-5 grid gap-4 lg:grid-cols-2">
      <Ranking title="Kategori terpopuler" subtitle="Minat pelanggan berdasarkan unit terjual" items={metrics.categories} />
      <section className="rounded-2xl border border-[#e1e5de] bg-white p-5"><h2 className="text-lg font-extrabold">Status pembayaran</h2><div className="mt-4 grid gap-3">{[["Terverifikasi", payments.filter((payment) => payment.status === "verified").length], ["Menunggu verifikasi", payments.filter((payment) => payment.status === "pending").length], ["Ditolak", payments.filter((payment) => payment.status === "rejected").length]].map(([label, count]) => <div key={label} className="flex justify-between border-b border-black/5 pb-2 text-sm"><span>{label}</span><b>{count}</b></div>)}</div></section>
    </div>
    <h2 className="mb-3 mt-6 text-lg font-extrabold">Pesanan terbaru</h2>
    <Table label="Pesanan terbaru" headings={["Pesanan", "Pelanggan", "Tanggal", "Status", "Total"]} rows={metrics.orders.slice(0, 5).map((order) => [<b>{order.id}</b>, order.customerName, dateText(orderDate(order)), <Pill>{orderStatusLabels[order.status] ?? order.status}</Pill>, money(order.total)])} />
  </>;
}

export function RealTransactions() {
  const { range, filter } = useRange();
  const state = useReportingData(range);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  if (state.status !== "success") return <><PageTitle marker="Pembayaran" title="Riwayat Transaksi" description="Lacak pembayaran akun pelanggan dan status verifikasinya." action={filter} /><ReportMessage state={state} /></>;
  const all = state.data.transactions
    .filter((payment) => within(payment.createdAt.slice(0, 10), range) || Boolean(payment.verifiedAt && within(payment.verifiedAt.slice(0, 10), range)))
    .filter((payment) => !status || payment.status === status)
    .filter((payment) => `${payment.ref} ${payment.orderId} ${payment.customerName}`.toLowerCase().includes(query.trim().toLowerCase()));
  return <>
    <PageTitle marker="Pembayaran" title="Riwayat Transaksi" description="Lacak pembayaran akun pelanggan dan status verifikasinya." action={filter} />
    <div className="mb-4 flex flex-wrap items-center gap-3"><Search value={query} set={setQuery} placeholder="Cari transaksi, pesanan, atau pelanggan" /><select aria-label="Status transaksi" className={control} value={status} onChange={(event) => setStatus(event.target.value)}><option value="">Semua status</option>{[["verified", "Terverifikasi"], ["pending", "Menunggu verifikasi"], ["rejected", "Ditolak"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
    <Table label="Daftar transaksi akun" headings={["Transaksi", "Pesanan", "Pelanggan", "Metode", "Nominal", "Tanggal", "Status"]} empty={all.length ? "Tidak ada transaksi yang cocok." : "Belum ada transaksi pada periode ini."} rows={all.map((payment) => [<b>{payment.ref}</b>, payment.orderId, payment.customerName, "QRIS", money(payment.amount), dateText((payment.verifiedAt ?? payment.createdAt).slice(0, 10)), <Pill>{payment.status === "verified" ? "Terverifikasi" : payment.status === "pending" ? "Menunggu verifikasi" : payment.status === "cancelled" ? "Dibatalkan" : "Ditolak"}</Pill>])} />
  </>;
}

export function RealReports() {
  const { range, filter } = useRange();
  const state = useReportingData(range);
  const [group, setGroup] = useState("week");
  if (state.status !== "success") return <><PageTitle marker="Keuangan" title="Laporan Penjualan" description="Ringkasan penjualan berdasarkan pesanan dan pembayaran akun." action={filter} /><ReportMessage state={state} /></>;
  const metrics = salesMetrics(state.data, range);
  const rows = salesTimeline(state.data, range, group);
  const headings = ["Periode", "Penjualan", "Pengeluaran", "Profit bersih", "Pesanan"];
  function exportExcel() {
    downloadSalesWorkbook([
      headings,
      ...rows.map((row) => [row.from === row.to ? dateText(row.from) : `${dateText(row.from)} – ${dateText(row.to)}`, row.sales, row.expenses, row.profit, row.orders]),
      ["Total periode", metrics.sales, metrics.expenses, metrics.profit, metrics.orders.length],
      [],
      ["Produk terlaris", "Unit"],
      ...metrics.products,
      [],
      ["Kategori terpopuler", "Unit"],
      ...metrics.categories,
    ], `laporan-penjualan-nexora_${range.from}_${range.to}.xlsx`);
  }
  return <>
    <PageTitle marker="Keuangan" title="Laporan Penjualan" description="Ringkasan penjualan, pengeluaran, dan profit berdasarkan periode." action={<div className="flex flex-wrap gap-2 print:hidden"><button type="button" className={secondary} onClick={() => window.print()}>Cetak / PDF</button><button type="button" className={secondary} onClick={exportExcel}>Unduh Excel</button></div>} />
    <div className="mb-5 flex flex-wrap items-center gap-3 print:hidden">{filter}<select aria-label="Pengelompokan laporan" className={secondary} value={group} onChange={(event) => setGroup(event.target.value)}><option value="day">Harian</option><option value="week">Mingguan</option><option value="month">Bulanan</option><option value="year">Tahunan</option></select></div>
    <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
      <Stat label="Penjualan" value={money(metrics.sales)} note="Pembayaran terverifikasi setelah pengembalian" icon="wallet" />
      <Stat label="Pengeluaran" value={money(metrics.expenses)} note="Catatan pengeluaran pada periode" icon="settings" />
      <Stat label="Profit bersih" value={money(metrics.profit)} note="Setelah modal dan pengeluaran" icon="chart" />
      <Stat label="Pesanan" value={metrics.orders.length} note="Pesanan dibuat pada periode" icon="bag" />
    </div>
    <RemoteTrend points={rows} />
    <div className="my-5 grid gap-4 lg:grid-cols-2">
      <Ranking title="Produk terlaris" subtitle="Unit pada pesanan terbayar di periode ini" items={metrics.products} />
      <Ranking title="Kategori terpopuler" subtitle="Minat pelanggan berdasarkan unit terjual" items={metrics.categories} />
    </div>
    <Table label="Laporan penjualan akun" headings={headings} empty="Belum ada data pada periode ini." rows={rows.map((row) => [row.from === row.to ? dateText(row.from) : `${dateText(row.from)} – ${dateText(row.to)}`, money(row.sales), money(row.expenses), <b>{money(row.profit)}</b>, row.orders])} />
  </>;
}
