import { useState, type ReactNode } from "react";
import { categories, localDay, statuses, type Category, type Customer, type Data, type Entry, type Order, type Product, type Promotion, type Settings, type Status } from "./data";
import { changeStatus, dateText, metrics, money, nextStatuses, orderTotals, reviewPayment, verifiedPayment, within } from "./model";
import { demoSession } from "./auth";
import { Stat, useRange } from "./Overview";
import { newId, updateData, upsert } from "./store";
import { control, Dialog, Editor, Fields, Glyph, PageTitle, paper, Pill, primary, Search, secondary, Table, type Field } from "./ui";

const text = (data: FormData, key: string) => String(data.get(key) ?? "").trim();
const number = (data: FormData, key: string) => Number(data.get(key));
const match = (query: string, ...terms: string[]) => terms.join(" ").toLowerCase().includes(query.trim().toLowerCase());
const activeOptions = ["Aktif", "Nonaktif"];
const activePill = (state: boolean) => <Pill>{state ? "Aktif" : "Nonaktif"}</Pill>;
const safeImage = (image: string) => /^\/assets\/[\w./%-]+$|^https:\/\/[^ ]+$/i.test(image) ? image : "";
const modalButton = (label: string, action: () => void) => <button className={secondary} onClick={action}>{label}</button>;

function Confirm({ name, close, remove }: { name: string; close: () => void; remove: () => void }) {
  return <Dialog title="Hapus data?" close={close}><p className="text-sm leading-6">“{name}” akan dihapus dari data simulasi.</p><div className="mt-5 flex justify-end gap-2"><button className={secondary} onClick={close}>Batal</button><button className={`${secondary} text-red-800`} onClick={remove}>Hapus</button></div></Dialog>;
}
function Tools({ children }: { children: ReactNode }) { return <div className="mb-4 flex flex-wrap items-center gap-3">{children}</div>; }

export function Products({ data }: { data: Data }) {
  const [query, setQuery] = useState(""), [category, setCategory] = useState("");
  const [edit, setEdit] = useState<Product | null>(null), [remove, setRemove] = useState<Product | null>(null);
  const products = data.products.filter((item) => match(query, item.name, item.category, item.packages) && (!category || category === item.category));
  const fields: Field[] = [{ name: "name", label: "Nama produk" }, { name: "category", label: "Kategori", options: categories },
    { name: "price", label: "Harga jual (Rp)", type: "number", min: 1 }, { name: "cost", label: "Biaya modal (Rp)", type: "number", min: 0 },
    { name: "image", label: "URL gambar", optional: true, hint: "Gunakan HTTPS atau path /assets/." }, { name: "packages", label: "Paket / durasi" },
    { name: "stock", label: "Ketersediaan", options: ["Tersedia", "Tidak tersedia"] }, { name: "status", label: "Status katalog", options: activeOptions }, { name: "description", label: "Deskripsi", type: "textarea" }];
  return <><PageTitle marker="Katalog" title="Produk & Layanan" description="Kelola produk premium, layanan kreatif, harga, paket, dan ketersediaan pada katalog simulasi." action={<button className={primary} onClick={() => setEdit({ id: newId("PR"), name: "", category: categories[0], price: 0, cost: 0, packages: "", description: "", image: "", available: true, active: true })}><Glyph name="plus" /> Tambah produk</button>} />
    <Tools><Search value={query} set={setQuery} placeholder="Cari produk atau paket" /><select aria-label="Kategori produk" className={control} value={category} onChange={(e) => setCategory(e.target.value)}><option value="">Semua kategori</option>{categories.map((c) => <option key={c}>{c}</option>)}</select></Tools>
    <Table label="Daftar produk" headings={["Produk / paket", "Kategori", "Harga / modal", "Ketersediaan", "Status", "Tindakan"]} rows={products.map((item) => [
      <div className="flex min-w-40 items-center gap-3">{safeImage(item.image) && <img src={safeImage(item.image)} alt="" onError={(e) => { e.currentTarget.hidden = true; }} className="size-11 shrink-0 rounded-lg object-cover" />}<div><b>{item.name}</b><p className="text-[#515b50]">{item.packages}</p></div></div>, item.category,
      <><b>{money(item.price)}</b><p className="text-[#515b50]">{money(item.cost)}</p></>, item.available ? "Tersedia" : "Tidak tersedia", activePill(item.active),
      <div className="flex gap-2">{modalButton("Edit", () => setEdit(item))}{modalButton("Hapus", () => setRemove(item))}</div>,
    ])} />
    {edit && <Editor title={data.products.some((p) => p.id === edit.id) ? "Edit produk" : "Tambah produk"} close={() => setEdit(null)} fields={fields} values={{ ...edit, stock: edit.available ? "Tersedia" : "Tidak tersedia", status: edit.active ? "Aktif" : "Nonaktif" }} save={(form) => {
      if (!text(form, "name") || !text(form, "description") || !text(form, "packages")) return;
      updateData((d) => ({ ...d, products: upsert(d.products, { id: edit.id, name: text(form, "name"), category: text(form, "category") as Category, price: number(form, "price"), cost: number(form, "cost"), description: text(form, "description"), image: safeImage(text(form, "image")), packages: text(form, "packages"), available: text(form, "stock") === "Tersedia", active: text(form, "status") === "Aktif" }) })); setEdit(null);
    }} />}
    {remove && <Confirm name={remove.name} close={() => setRemove(null)} remove={() => { updateData((d) => ({ ...d, products: d.products.filter((p) => p.id !== remove.id) })); setRemove(null); }} />}
  </>;
}

export function Orders({ data }: { data: Data }) {
  const [query, setQuery] = useState(""), [filter, setFilter] = useState("");
  const [id, selectOrder] = useState("");
  const customer = (id: string) => data.customers.find((c) => c.id === id);
  const order = data.orders.find((item) => item.id === id);
  const visible = data.orders.filter((item) => (!filter || item.status === filter) && match(query, item.id, customer(item.customerId)?.name ?? "", ...item.lines.map((line) => line.name)));
  const statusChoices = order ? [order.status, ...nextStatuses(data, order)] : [];
  return <><PageTitle marker="Operasional" title="Pesanan" description="Pesanan baru masuk dari checkout pelanggan. Tinjau detail, verifikasi bukti pembayaran, dan perbarui status di sini." />
    <Tools><Search value={query} set={setQuery} placeholder="Cari ID, pelanggan, atau produk" /><select aria-label="Status pesanan" className={control} value={filter} onChange={(e) => setFilter(e.target.value)}><option value="">Semua status</option>{statuses.map((s) => <option key={s}>{s}</option>)}</select></Tools>
    <Table label="Daftar pesanan" headings={["Pesanan", "Pelanggan", "Produk", "Total", "Status", "Tindakan"]} rows={visible.map((item) => [
      <><b className="break-all">{item.id}</b><p className="text-[#515b50]">{dateText(item.date)}</p></>, customer(item.customerId)?.name ?? "—", item.lines.map(({ name }) => name).join(", "), money(orderTotals(item).net), <Pill>{item.status}</Pill>, modalButton("Detail", () => selectOrder(item.id)),
    ])} />
    {order && <OrderDetails key={id} order={order} data={data} person={customer(order.customerId)} choices={statusChoices} close={() => selectOrder("")} />}
  </>;
}
function OrderDetails({ order, data, person, choices, close }: { order: Order; data: Data; person?: Customer; choices: Status[]; close: () => void }) {
  const transactions = data.transactions.filter((t) => t.orderId === order.id);
  const paid = verifiedPayment(data, order.id), summary = orderTotals(order, paid);
  const hasService = order.lines.some((line) => line.category !== categories[0]);
  const pending = transactions.some((t) => t.status === "Menunggu verifikasi");
  const [status, setStatus] = useState(order.status), [amount, setAmount] = useState(0);
  const [references, setReferences] = useState<Record<string, string>>({});
  const selectedStatus = choices.includes(status) ? status : order.status;
  const reviewer = demoSession();
  function review(id: string, approve: boolean) {
    if (reviewer?.role !== "admin") return;
    const reference = references[id]?.trim() ?? "";
    updateData((current) => reviewPayment(current, id, approve, reviewer.email, reference));
  }
  return <Dialog title={`Pesanan ${order.id}`} close={close}>
    <div className="flex flex-wrap justify-between gap-3"><div><b>{person?.name ?? "Pelanggan"}</b><p className="text-sm text-[#515b50]">{dateText(order.date)}</p></div><Pill>{order.status}</Pill></div>
    {order.contact && <div className="mt-3 space-y-1 text-sm"><p><b>WhatsApp:</b> {order.contact.whatsapp}</p><p className="break-words"><b>Alamat:</b> {order.contact.address || "Tidak diisi · pengiriman digital"}</p></div>}
    <ul className="my-4 space-y-2 rounded-xl bg-[#f5f7f4] p-4">{order.lines.map((line, index) => <li key={`${line.productId}-${index}`} className="flex justify-between gap-2 text-sm"><span>{line.name} × {line.quantity}{line.package && <span className="block">{line.package}</span>}{line.details && <span className="block break-words">{line.details}</span>}</span><b>{money(line.price * line.quantity)}</b></li>)}</ul>
    <dl className="space-y-2 text-sm">{[["Diskon", summary.discount], ["Total pesanan", summary.net], ...(hasService ? [[`DP jasa (${order.dp}%)`, summary.dp]] : []), ["Pembayaran awal (aplikasi + DP jasa)", summary.due], ["Terverifikasi", paid], ["Sisa pembayaran", summary.remaining]].map(([label, value]) => <div key={label} className="flex justify-between gap-3"><dt>{label}</dt><dd className="font-extrabold">{money(Number(value))}</dd></div>)}</dl>
    <form className="mt-5 flex flex-wrap items-end gap-2 border-t border-black/10 pt-4" onSubmit={(e) => { e.preventDefault(); if (selectedStatus !== order.status) updateData((d) => changeStatus(d, order.id, selectedStatus)); }}>
      <label className="grid flex-1 gap-1.5 text-sm font-bold">Status pesanan<select value={selectedStatus} className={control} onChange={(e) => setStatus(e.target.value as Status)}>{choices.map((s) => <option key={s}>{s}</option>)}</select></label><button className={secondary} disabled={selectedStatus === order.status}>Ubah status</button>
    </form>
    {order.status === "Diproses" && summary.remaining > 0 && <p className="mt-2 text-sm">Lunasi sisa tagihan sebelum pesanan ditandai Dikirim. Untuk produk digital, Dikirim berarti akses atau hasil sudah diserahkan.</p>}
    <h3 className="mb-2 mt-5 font-extrabold">Bukti pembayaran simulasi</h3>
    {transactions.length ? transactions.map((t) => <div key={t.id} className="mb-2 rounded-xl border border-black/10 p-3 text-sm"><div className="flex flex-wrap justify-between gap-2"><b>{t.id} · {money(t.amount)}</b><Pill>{t.status}</Pill></div><p className="mt-1 text-[#515b50]">{t.method} · {dateText(t.date)}</p>
      {t.reference && <p className="mt-2 break-words">Catatan: {t.reference}</p>}
      {t.reviewedBy && <p className="mt-1 break-words">Ditinjau oleh {t.reviewedBy}</p>}
      {t.status === "Menunggu verifikasi" && !["Dibatalkan", "Selesai"].includes(order.status) && <div className="mt-3 space-y-2">{t.method.includes("WhatsApp") && <p className="break-words">Cocokkan lampiran di chat WhatsApp dengan ID <b className="break-all">{order.id}</b> dan nominal transaksi. Lampiran tidak disalin ke dasbor.</p>}<label className="grid gap-1 font-bold">Referensi atau alasan penolakan<input value={references[t.id] ?? ""} maxLength={180} onChange={(event) => setReferences({ ...references, [t.id]: event.target.value })} className={control} /></label><div className="flex flex-wrap gap-2"><button className={primary} disabled={t.amount > summary.remaining || t.method.includes("WhatsApp") && !references[t.id]?.trim()} onClick={() => review(t.id, true)}>Verifikasi</button><button className={secondary} onClick={() => review(t.id, false)}>Tolak</button></div></div>}</div>) : <p className="text-sm text-[#515b50]">Belum ada pengajuan bukti untuk pesanan ini.</p>}
    {!order.demoTotals && !pending && summary.remaining > 0 && order.status !== "Dibatalkan" && <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); const value = amount || Math.min(summary.remaining, paid ? summary.remaining : summary.due); if (!value || value > summary.remaining) return;
      updateData((d) => ({ ...d, orders: d.orders.map((item) => item.id === order.id && ["Menunggu pembayaran", "Pembayaran ditolak"].includes(item.status) ? { ...item, status: "Menunggu verifikasi", history: [{ date: localDay(), message: "Bukti contoh dicatat" }, ...item.history] } : item), transactions: [{ id: newId("TRX"), orderId: order.id, date: localDay(), amount: value, status: "Menunggu verifikasi", method: "QRIS" }, ...d.transactions] }));
      setAmount(0);
    }}><label className="grid gap-1 text-sm font-bold">Nominal (Rp)<input type="number" min={1} max={summary.remaining} value={amount || ""} placeholder={String(Math.min(summary.remaining, paid ? summary.remaining : summary.due))} onChange={(e) => setAmount(Number(e.target.value))} className={control} /></label><button className={secondary}>Catat bukti contoh</button></form>}
    <h3 className="mb-2 mt-5 font-extrabold">Riwayat status</h3><ol className="space-y-2 text-sm text-[#515b50]">{order.history.map((item, i) => <li key={i}>{dateText(item.date)} · {item.message}</li>)}</ol>
  </Dialog>;
}

export function Customers({ data }: { data: Data }) {
  const [query, setQuery] = useState(""), [filter, setFilter] = useState(""), [person, setPerson] = useState<Customer | null>(null);
  const rows = data.customers.map((item) => {
    const paid = data.transactions.filter((t) => t.status === "Terverifikasi" && data.orders.some((order) => order.id === t.orderId && order.customerId === item.id));
    return { item, count: paid.length, spend: paid.reduce((sum, t) => sum + t.amount, 0) };
  }).filter(({ item, count }) => match(query, item.name) && (!filter || (filter === "paid" ? count > 0 : count === 0)));
  return <><PageTitle marker="Komunitas NEXORA" title="Pelanggan" description="Telusuri pelanggan, jumlah transaksi terverifikasi, dan riwayat pesanan mereka." /><Tools><Search value={query} set={setQuery} placeholder="Cari nama pelanggan" /><select aria-label="Aktivitas pelanggan" className={control} value={filter} onChange={(e) => setFilter(e.target.value)}><option value="">Semua pelanggan</option><option value="paid">Sudah bertransaksi</option><option value="new">Belum bertransaksi</option></select></Tools>
    <Table label="Pelanggan" headings={["Nama", "Registrasi", "Transaksi", "Total pengeluaran", "Tindakan"]} rows={rows.map(({ item, count, spend }) => [<b>{item.name}</b>, dateText(item.date), count, money(spend), modalButton("Riwayat", () => setPerson(item))])} />
    {person && <Dialog title={person.name} close={() => setPerson(null)}><h3 className="my-4 font-extrabold">Riwayat pesanan</h3><ul className="space-y-2">{data.orders.filter((item) => item.customerId === person.id).map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-black/10 py-2 text-sm"><b>{item.id}</b><span>{money(orderTotals(item).net)}</span><Pill>{item.status}</Pill></li>)}</ul>{!data.orders.some((item) => item.customerId === person.id) && <p className="text-sm">Belum ada pesanan.</p>}</Dialog>}
  </>;
}

export function Promotions({ data }: { data: Data }) {
  const [edit, setEdit] = useState<Promotion | null>(null), [remove, setRemove] = useState<Promotion | null>(null), [error, setError] = useState("");
  const open = (value: Promotion) => { setError(""); setEdit(value); };
  return <><PageTitle marker="Pemasaran" title="Promo & Diskon" description="Atur syarat, periode, dan status promo. Diskon maksimal 30% dan tidak ditumpuk." action={<button className={primary} onClick={() => open({ id: newId("P"), name: "", kind: "Multi-produk", percent: 10, minimum: 2, from: localDay(), to: localDay(), terms: "", active: true })}><Glyph name="plus" /> Tambah promo</button>} />
    <Table label="Daftar promo" headings={["Promo", "Jenis", "Diskon", "Periode", "Status", "Tindakan"]} rows={data.promotions.map((p) => [<><b>{p.name}</b><p className="text-[#515b50]">{p.terms}</p></>, p.kind, `${p.percent}%`, `${dateText(p.from)} – ${dateText(p.to)}`, activePill(p.active), <div className="flex gap-2">{modalButton("Edit", () => open(p))}{modalButton("Hapus", () => setRemove(p))}</div>])} />
    {edit && <Editor title="Pengaturan promo" close={() => setEdit(null)} values={{ ...edit, status: edit.active ? "Aktif" : "Nonaktif" }} fields={[
      { name: "name", label: "Nama promo" }, { name: "kind", label: "Jenis", options: ["Pembelian pertama", "Multi-produk"] },
      { name: "percent", label: "Diskon (%)", type: "number", min: 1, max: 30 }, { name: "minimum", label: "Minimum unit", type: "number", min: 1 },
      { name: "from", label: "Tanggal mulai", type: "date" }, { name: "to", label: "Tanggal berakhir", type: "date" },
      { name: "status", label: "Status", options: activeOptions }, { name: "terms", label: "Syarat dan ketentuan", type: "textarea" },
    ]} save={(form) => {
      if (text(form, "from") > text(form, "to")) { setError("Tanggal akhir tidak boleh sebelum tanggal mulai."); return; }
      const kind = text(form, "kind") as Promotion["kind"];
      const item: Promotion = { id: edit.id, kind, name: text(form, "name"), percent: number(form, "percent"), minimum: kind === "Multi-produk" ? Math.max(2, number(form, "minimum")) : number(form, "minimum"), from: text(form, "from"), to: text(form, "to"), terms: text(form, "terms"), active: text(form, "status") === "Aktif" };
      updateData((d) => ({ ...d, promotions: upsert(d.promotions, item) })); setEdit(null);
    }}>{error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}</Editor>}
    {remove && <Confirm name={remove.name} close={() => setRemove(null)} remove={() => { updateData((d) => ({ ...d, promotions: d.promotions.filter((p) => p.id !== remove.id) })); setRemove(null); }} />}
  </>;
}

export function Finance({ data }: { data: Data }) {
  const { range, filter } = useRange();
  const m = metrics(data, range);
  const [edit, setEdit] = useState<Entry | null>(null), [remove, setRemove] = useState<Entry | null>(null);
  const plainAmount = (value: number) => new Intl.NumberFormat("id-ID").format(value);
  return <><PageTitle marker="Arus kas" title="Keuangan" description="Pantau pemasukan, biaya modal, dan biaya operasional. Profit dihitung dari pemasukan dikurangi seluruh pengeluaran." action={<button className={primary} onClick={() => setEdit({ id: newId("E"), name: "", date: localDay(), type: "Pengeluaran", amount: 0, category: "Operasional" })}><Glyph name="plus" /> Tambah catatan</button>} />
    <Tools>{filter}</Tools><div className="grid grid-cols-2 gap-3 md:grid-cols-3">{[
      ["Pemasukan terverifikasi", m.sales, "Pembayaran pelanggan, tanpa transaksi batal", "wallet"], ["Transaksi terverifikasi", m.paid.length, "Pembayaran yang sudah diverifikasi", "check"], ["Profit bersih", m.profit, "Pemasukan dan penyesuaian dikurangi biaya", "chart"],
      ["Modal produk", m.capital, "Biaya pesanan dan modal tambahan", "box"], ["Biaya operasional", m.operational, "Biaya manual operasional", "settings"], ["Arus kas bersih", m.income - m.expense, "Selisih kas pada periode ini", "wallet"],
    ].map(([label, value, note, icon]) => <Stat key={label} label={String(label)} value={plainAmount(Number(value))} note={String(note)} icon={String(icon)} />)}</div>
    <h2 className="mb-3 mt-6 text-lg font-extrabold">Riwayat pemasukan terverifikasi</h2>
    <Table label="Riwayat pemasukan terverifikasi" headings={["Tanggal verifikasi", "ID transaksi", "Pesanan", "Produk", "Nominal"]} rows={[...m.paid].sort((a, b) => b.date.localeCompare(a.date)).map((item) => [dateText(item.date), <b>{item.id}</b>, item.orderId, data.orders.find((order) => order.id === item.orderId)?.lines.map((line) => line.name).join(", ") ?? "—", plainAmount(item.amount)])} />
    <h2 className="mb-3 mt-6 text-lg font-extrabold">Catatan kas manual</h2>
    <Table label="Catatan keuangan manual" headings={["Tanggal", "Keterangan", "Kategori", "Jenis", "Nominal", "Tindakan"]} rows={data.entries.filter((item) => within(item.date, range)).map((item) => [dateText(item.date), <b>{item.name}</b>, item.category, <Pill>{item.type}</Pill>, plainAmount(item.amount), <div className="flex gap-2">{modalButton("Edit", () => setEdit(item))}{modalButton("Hapus", () => setRemove(item))}</div>])} />
    {edit && <Editor title="Catatan kas" close={() => setEdit(null)} values={edit} fields={[
      { name: "name", label: "Keterangan" }, { name: "date", label: "Tanggal", type: "date" }, { name: "type", label: "Jenis", options: ["Pemasukan", "Pengeluaran"] },
      { name: "category", label: "Kategori", options: ["Penyesuaian", "Operasional", "Modal tambahan"] }, { name: "amount", label: "Nominal", type: "number", min: 1 },
    ]} save={(form) => { const type = text(form, "type") as Entry["type"]; updateData((d) => ({ ...d, entries: upsert(d.entries, { id: edit.id, type, name: text(form, "name"), date: text(form, "date"), amount: number(form, "amount"), category: type === "Pemasukan" ? "Penyesuaian" : text(form, "category") as Entry["category"] }) })); setEdit(null); }} />}
    {remove && <Confirm name={remove.name} close={() => setRemove(null)} remove={() => { updateData((d) => ({ ...d, entries: d.entries.filter((p) => p.id !== remove.id) })); setRemove(null); }} />}
  </>;
}

export function Transactions({ data }: { data: Data }) {
  const { range, filter } = useRange();
  const [query, setQuery] = useState(""), [status, setStatus] = useState("");
  const customer = (id: string) => data.customers.find((c) => c.id === data.orders.find((o) => o.id === id)?.customerId)?.name ?? "—";
  return <><PageTitle marker="Pembayaran" title="Riwayat Transaksi" description="Lacak pembayaran pelanggan, referensi pesanan, dan status verifikasi." action={filter} />
    <Tools><Search value={query} set={setQuery} placeholder="Cari transaksi, pesanan, atau pelanggan" /><select aria-label="Status transaksi" className={control} value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Semua status</option>{["Terverifikasi", "Menunggu verifikasi", "Ditolak", "Dibatalkan"].map((s) => <option key={s}>{s}</option>)}</select></Tools>
    <Table label="Daftar pembayaran" headings={["Transaksi", "Pesanan", "Pelanggan", "Metode", "Nominal", "Tanggal", "Status"]} rows={data.transactions.filter((t) => within(t.date, range) && (!status || t.status === status) && match(query, t.id, t.orderId, customer(t.orderId))).map((t) => [<b>{t.id}</b>, t.orderId, customer(t.orderId), t.method, money(t.amount), dateText(t.date), <Pill>{t.status}</Pill>])} />
  </>;
}

export function WebsiteSettings({ settings }: { settings: Settings }) {
  const [saved, setSaved] = useState(false);
  return <><PageTitle marker="Identitas toko" title="Pengaturan Website" description="Atur identitas, kontak, dan pembayaran pada ruang kerja ini. Pengaturan contoh tidak mengubah storefront pelanggan." />
    <form className={`${paper} max-w-3xl p-5 sm:p-6`} onChange={() => setSaved(false)} onSubmit={(e) => {
      e.preventDefault(); const form = new FormData(e.currentTarget);
      updateData((d) => ({ ...d, settings: { brand: text(form, "brand"), logo: safeImage(text(form, "logo")), email: text(form, "email"), whatsapp: text(form, "whatsapp"), payment: text(form, "payment"), dp: number(form, "dp"), description: text(form, "description") } })); setSaved(true);
    }}>
      <Fields values={settings} fields={[{ name: "brand", label: "Nama brand" }, { name: "logo", label: "URL logo", optional: true }, { name: "email", label: "Email bisnis", type: "email" }, { name: "whatsapp", label: "WhatsApp bisnis", type: "tel", optional: true }, { name: "payment", label: "Informasi pembayaran" }, { name: "dp", label: "Persentase DP pesanan contoh", type: "number", min: 0, max: 100 }, { name: "description", label: "Deskripsi website", type: "textarea" }]} />
      <div className="mt-5 flex flex-wrap items-center gap-3"><button className={primary}>Simpan pengaturan</button>{saved && <span role="status" className="text-sm font-bold text-[#214729]">Pengaturan simulasi tersimpan.</span>}</div>
    </form></>;
}
