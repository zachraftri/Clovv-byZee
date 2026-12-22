import { useEffect, useState } from "react";
import { adminApi, type AdminCustomer, type AdminOrder } from "../../services/adminApi";
import { control, Dialog, PageTitle, Pill, primary, Search, secondary, Table } from "./ui";

const money = (value: number) => `Rp${new Intl.NumberFormat("id-ID").format(value)}`;
const orderStatuses: Record<string, string> = {
  pending: "Menunggu pembayaran",
  verification: "Menunggu verifikasi",
  paid: "Pembayaran terverifikasi",
  processing: "Diproses",
  shipped: "Dikirim",
  completed: "Selesai",
  cancelled: "Dibatalkan",
  rejected: "Pembayaran ditolak",
};

function dateText(value: string) {
  return new Date(value).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

function message(error: unknown) {
  return error instanceof Error ? error.message : "Data tidak dapat dimuat.";
}

export function RealOrders() {
  const [orders, setOrders] = useState<AdminOrder[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [selectedId, setSelectedId] = useState("");

  async function reload() {
    try {
      setOrders(await adminApi.orders());
      setError("");
    } catch (reason) {
      setError(message(reason));
    }
  }

  useEffect(() => {
    void reload();
  }, []);

  const selectedOrder = orders?.find((order) => order.id === selectedId);
  const visible = (orders ?? []).filter((order) =>
    (!filter || order.status === filter) &&
    `${order.id} ${order.customerName} ${order.items.map((item) => item.name).join(" ")}`
      .toLowerCase().includes(query.trim().toLowerCase()),
  );

  return <>
    <PageTitle marker="Operasional" title="Pesanan" description="Pesanan pelanggan dan status pembayaran yang tersimpan di akun mereka." />
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <Search value={query} set={setQuery} placeholder="Cari ID, pelanggan, atau produk" />
      <select aria-label="Status pesanan" className={control} value={filter} onChange={(event) => setFilter(event.target.value)}>
        <option value="">Semua status</option>
        {Object.entries(orderStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <button className={secondary} type="button" onClick={() => void reload()}>Muat ulang</button>
    </div>
    {orders === null && !error ? <p role="status" className="rounded-2xl border border-[#e1e5de] bg-white p-7 text-center text-sm">Memuat pesanan...</p> :
      error ? <p role="alert" className="rounded-2xl border border-red-200 bg-white p-7 text-center text-sm text-red-800">{error}</p> :
        <Table label="Daftar pesanan pelanggan" headings={["Pesanan", "Pelanggan", "Produk", "Total", "Status", "Tindakan"]}
          empty={orders?.length ? "Tidak ada data yang cocok." : "Belum ada pesanan pelanggan."}
          rows={visible.map((order) => [
            <><b className="break-all">{order.id}</b><p className="text-[#515b50]">{dateText(order.createdAt)}</p></>,
            <b>{order.customerName}</b>,
            order.items.map((item) => `${item.name} × ${item.quantity}`).join(", "),
            money(order.total),
            <Pill>{orderStatuses[order.status] ?? order.status}</Pill>,
            <button type="button" className={secondary} onClick={() => setSelectedId(order.id)}>Detail</button>,
          ])} />}
    {selectedOrder && <RealOrderDetails key={selectedOrder.id} order={selectedOrder} close={() => setSelectedId("")} reload={reload} />}
  </>;
}

function RealOrderDetails({ order, close, reload }: { order: AdminOrder; close: () => void; reload: () => Promise<void> }) {
  const transitions: Record<string, string[]> = {
    paid: ["processing"],
    processing: order.remaining === 0 ? ["shipped"] : [],
    shipped: order.remaining === 0 ? ["completed"] : [],
  };
  const allowed = [...(transitions[order.status] ?? []), ...(["cancelled", "completed"].includes(order.status) ? [] : ["cancelled"])];
  const [status, setStatus] = useState(order.status);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function changeStatus() {
    setBusy(true);
    setError("");
    try {
      await adminApi.updateOrderStatus(order.id, status);
      await reload();
    } catch (reason) {
      setError(message(reason));
    } finally {
      setBusy(false);
    }
  }

  async function reviewPayment(ref: string, approve: boolean) {
    setBusy(true);
    setError("");
    try {
      await adminApi.verify(ref, approve, note);
      setNote("");
      window.dispatchEvent(new Event("nexora:data-updated"));
      await reload();
    } catch (reason) {
      setError(message(reason));
    } finally {
      setBusy(false);
    }
  }

  return <Dialog title={`Pesanan ${order.id}`} close={close}>
    <div className="flex flex-wrap justify-between gap-3">
      <div><b>{order.customerName}</b><p className="text-sm text-[#515b50]">{order.whatsapp || "WhatsApp tidak tersedia"}</p></div>
      <Pill>{orderStatuses[order.status] ?? order.status}</Pill>
    </div>
    <ul className="my-4 space-y-2 rounded-xl bg-[#f5f7f4] p-4">{order.items.map((item, index) =>
      <li key={`${item.name}-${index}`} className="flex justify-between gap-2 text-sm"><span>{item.name} × {item.quantity}{item.package && <span className="block">{item.package}</span>}</span><b>{money(item.total)}</b></li>,
    )}</ul>
    <dl className="space-y-2 text-sm">
      {[["Subtotal", order.subtotal], ["Diskon", order.discount], ["Total", order.total], ["Terverifikasi", order.paid], ["Sisa pembayaran", order.remaining]].map(([label, amount]) =>
        <div key={label} className="flex justify-between gap-3"><dt>{label}</dt><dd className="font-extrabold">{money(Number(amount))}</dd></div>,
      )}
    </dl>
    <form className="mt-5 flex flex-wrap items-end gap-2 border-t border-black/10 pt-4" onSubmit={(event) => { event.preventDefault(); void changeStatus(); }}>
      <label className="grid flex-1 gap-1.5 text-sm font-bold">Ubah status pesanan
        <select className={control} value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value={order.status}>{orderStatuses[order.status] ?? order.status}</option>
          {allowed.map((value) => <option key={value} value={value}>{orderStatuses[value]}</option>)}
        </select>
      </label>
      <button className={secondary} disabled={busy || status === order.status}>Simpan status</button>
    </form>
    <h3 className="mb-2 mt-5 font-extrabold">Pembayaran</h3>
    {order.payments.length ? order.payments.map((payment) => <div key={payment.ref} className="mb-2 rounded-xl border border-black/10 p-3 text-sm">
      <div className="flex flex-wrap justify-between gap-2"><b>{payment.ref} · {money(payment.amount)}</b><Pill>{payment.status === "pending" ? "Menunggu verifikasi" : payment.status === "verified" ? "Terverifikasi" : "Ditolak"}</Pill></div>
      <p className="mt-1 text-[#515b50]">{payment.type} · {dateText(payment.createdAt)}</p>
      {payment.proofReference && <p className="mt-2 break-words">Referensi bukti: {payment.proofReference}</p>}
      {payment.adminNote && <p className="mt-1 break-words">Catatan admin: {payment.adminNote}</p>}
      {payment.status === "pending" && <div className="mt-3 space-y-2">
        <label className="grid gap-1 font-bold">Catatan verifikasi atau alasan penolakan
          <input className={control} value={note} maxLength={180} onChange={(event) => setNote(event.target.value)} />
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={primary} disabled={busy} onClick={() => void reviewPayment(payment.ref, true)}>Verifikasi</button>
          <button type="button" className={secondary} disabled={busy} onClick={() => void reviewPayment(payment.ref, false)}>Tolak</button>
        </div>
      </div>}
    </div>) : <p className="text-sm text-[#515b50]">Belum ada pembayaran.</p>}
    {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
  </Dialog>;
}

export function RealCustomers() {
  const [customers, setCustomers] = useState<AdminCustomer[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

  useEffect(() => {
    let active = true;
    adminApi.customers().then((data) => {
      if (active) setCustomers(data);
    }).catch((reason: unknown) => {
      if (active) setError(message(reason));
    });
    return () => { active = false; };
  }, []);

  const visible = (customers ?? []).filter((customer) =>
    customer.name.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return <>
    <PageTitle marker="Komunitas NEXORA" title="Pelanggan" description="Pelanggan terdaftar dan transaksi yang tersimpan di backend." />
    <div className="mb-4"><Search value={query} set={setQuery} placeholder="Cari nama pelanggan" /></div>
    {customers === null && !error ? <p role="status" className="rounded-2xl border border-[#e1e5de] bg-white p-7 text-center text-sm">Memuat pelanggan...</p> :
      error ? <p role="alert" className="rounded-2xl border border-red-200 bg-white p-7 text-center text-sm text-red-800">{error}</p> :
        <Table label="Pelanggan terdaftar" headings={["Nama", "Pesanan", "Total pembayaran terverifikasi"]}
          empty={customers?.length ? "Tidak ada pelanggan yang cocok." : "Belum ada pelanggan terdaftar."}
          rows={visible.map((customer) => [
            <b>{customer.name}</b>,
            customer.orderCount,
            money(customer.totalSpent),
          ])} />}
  </>;
}
