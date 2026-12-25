import { useState } from "react";
import { Link } from "react-router";
import { type Data } from "./data";
import { downloadSalesWorkbook } from "./excel";
import { dateText, metrics, money, rangeFor, reportTimeline, timeline, type Range } from "./model";
import { DateFilter, Glyph, PageTitle, Pill, RangeLabel, Table, paper, secondary } from "./ui";

export function useRange() {
  const [period, setPeriod] = useState("month");
  const [custom, setCustom] = useState<Range>(() => rangeFor("month"));
  const range = period === "custom" ? custom : rangeFor(period);
  return { range, filter: <DateFilter period={period} setPeriod={setPeriod} range={range} setRange={setCustom} /> };
}

export function Stat({ label, value, icon, note }: { label: string; value: string | number; icon: string; note: string }) {
  return <article className={`${paper} px-4 py-4`}><div className="mb-3 grid size-9 place-items-center rounded-xl bg-[#eff3ed] text-[#36503a]"><Glyph name={icon} /></div><p className="text-sm font-semibold text-[#515b50]">{label}</p><p className="mt-1 break-words text-xl font-extrabold tracking-tight 2xl:text-2xl">{value}</p><p className="mt-2 text-sm leading-5 text-[#515b50]">{note}</p></article>;
}

function Banner({ name }: { name: string }) {
  return <div className="relative isolate mb-5 overflow-hidden rounded-2xl border border-[#ecdce5] bg-[#fff0f8] px-5 py-5 sm:px-6">
    <svg aria-hidden="true" viewBox="0 0 385 144" className="pointer-events-none absolute -right-8 -top-1 -z-10 hidden h-[145%] w-[43%] text-[#ba4a8b]/35 sm:block" fill="none">
      <g stroke="currentColor">{Array.from({ length: 10 }, (_, i) => <path key={i} d={`M${72 + i * 12} -12 C${20 + i * 15} 48 ${182 + i * 10} 60 ${153 + i * 16} 155`} />)}</g>
      <circle cx="260" cy="54" r="31" fill="#FFB3DE" fillOpacity=".55" /><path d="M257 36v34m-17-17h34m-29-12 24 24m0-24-24 24" stroke="#713453" strokeWidth="1.2" />
    </svg>
    <p className="mb-2 inline-flex items-center gap-2 text-sm font-bold text-[#693b56]"><span className="size-2 rounded-full bg-[#ae547f]" /> Ruang kerja NEXORA</p>
    <p className="text-lg font-extrabold tracking-tight sm:text-xl">Selamat datang, {name}.</p><p className="mt-1 max-w-md text-sm leading-6 text-[#57384a]">Pantau penjualan dan kelola operasional dari satu tempat.</p>
  </div>;
}

export function Trend({ data, range }: { data: Data; range: Range }) {
  const series = timeline(data, range, 7);
  const highest = Math.max(1000, ...series.flatMap((item) => [item.sales, item.profit]));
  const lowest = Math.min(0, ...series.map((item) => item.profit));
  const peak = Math.ceil(highest / 4 / 1000) * 4000;
  const y = (amount: number) => 14 + (peak - amount) / (peak - lowest) * 142;
  const x = (i: number) => 57 + i * (516 / Math.max(series.length - 1, 1)) + (series.length === 1 ? 258 : 0);
  const points = (key: "sales" | "profit") => series.map((value, i) => `${x(i)},${y(value[key])}`).join(" ");
  const formats = (n: number) => new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 }).format(n);
  return <article className={`${paper} min-w-0 overflow-hidden p-5`}><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-extrabold">Tren penjualan & profit</h2><p className="mt-1 text-sm text-[#515b50]">Pembayaran terverifikasi dibanding profit bersih</p></div><div className="flex flex-wrap gap-3 text-sm font-semibold text-[#485447]"><span className="flex items-center gap-2"><i className="size-2.5 rounded-full bg-[#246f3b]" />Penjualan</span><span className="flex items-center gap-2"><i className="size-2.5 rounded-full bg-[#ad4c83]" />Profit</span></div></div>
    <div className="mt-4 overflow-x-auto"><svg viewBox="0 0 600 185" role="img" aria-label="Grafik garis penjualan dan profit berdasarkan periode terpilih" className="min-w-[430px] w-full">
      {Array.from({ length: 5 }, (_, i) => {
        const amount = peak - (peak - lowest) * i / 4;
        return <g key={i}><line x1="52" x2="586" y1={y(amount)} y2={y(amount)} stroke="#e1e8e0" strokeDasharray="4 5" /><text x="43" y={y(amount) + 4} fontSize="12" fill="#515b50" textAnchor="end">{formats(amount)}</text></g>;
      })}
      <polyline points={points("sales")} fill="none" stroke="#246f3b" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /><polyline points={points("profit")} fill="none" stroke="#ad4c83" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {series.map((value, i) => <g key={value.from}><circle cx={x(i)} cy={y(value.sales)} r="4" fill="white" stroke="#246f3b" strokeWidth="2"><title>{dateText(value.from)}: {money(value.sales)}</title></circle><circle cx={x(i)} cy={y(value.profit)} r="3.5" fill="white" stroke="#ad4c83" strokeWidth="2"><title>{dateText(value.from)}: {money(value.profit)}</title></circle><text x={x(i)} y="179" fontSize="12" fill="#515b50" textAnchor="middle">{new Date(`${value.from}T12:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short" })}</text></g>)}
    </svg></div>
    <details className="mt-1 text-sm text-[#515b50]"><summary className="flex min-h-11 w-fit items-center font-bold">Lihat angka grafik</summary><ul className="space-y-2">{series.map((point) => <li key={point.from}>{dateText(point.from)}: penjualan {money(point.sales)}, profit {money(point.profit)}</li>)}</ul></details>
  </article>;
}

export function Ranking({ title, subtitle, items }: { title: string; subtitle: string; items: [string, number][] }) {
  return <article className={`${paper} p-5`}><h2 className="text-lg font-extrabold">{title}</h2><p className="mt-1 text-sm text-[#515b50]">{subtitle}</p><ol className="mt-5 space-y-3.5">{items.slice(0, 5).map(([name, count], i) => <li key={name}><div className="flex items-center justify-between gap-3 text-sm"><span className="font-semibold">{name}</span><b className="shrink-0">{count} unit</b></div><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#eff3ed]"><span style={{ width: `${100 * count / items[0][1]}%` }} className={`block h-full rounded-full ${i === 0 ? "bg-[#57db73]" : i === 1 ? "bg-[#e9a0c9]" : "bg-[#a8c8a9]"}`} /></div></li>)}</ol>{!items.length && <p className="mt-4 text-sm text-[#515b50]">Belum ada penjualan untuk periode ini.</p>}</article>;
}

export function Dashboard({ data, name }: { data: Data; name: string }) {
  const { range, filter } = useRange();
  const m = metrics(data, range);
  const waiting = m.transactions.filter((t) => t.status === "Menunggu verifikasi").length;
  return <>
    <PageTitle marker="Ringkasan bisnis" title="Dashboard" description="Gambaran kinerja toko, aktivitas pesanan, dan pembayaran NEXORA." action={filter} />
    <Banner name={name} />
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="text-base font-extrabold">Ikhtisar kinerja</h2><RangeLabel range={range} /></div>
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
      <Stat label="Total penjualan" value={money(m.sales)} note="Pembayaran terverifikasi" icon="wallet" />
      <Stat label="Arus kas bersih" value={money(m.income - m.expense)} note="Selisih pemasukan dan pengeluaran" icon="wallet" />
      <Stat label="Total pesanan" value={m.orders.length} note="Pesanan pada periode ini" icon="bag" />
      <Stat label="Sedang diproses" value={m.processing} note="Dalam pengerjaan / aktivasi" icon="clock" />
      <Stat label="Pesanan selesai" value={m.completed} note="Pesanan yang dituntaskan" icon="check" />
      <Stat label="Total pelanggan" value={m.customers} note="Terdaftar hingga akhir periode" icon="people" />
    </div>
    <div className="mt-5 grid gap-4 xl:grid-cols-[1.75fr_1fr]"><Trend data={data} range={range} /><Ranking title="Produk terlaris" subtitle="Berdasarkan unit pada pesanan yang dibayar" items={m.products} /></div>
    <div className="mt-5 grid gap-4 lg:grid-cols-2"><Ranking title="Kategori terpopuler" subtitle="Minat pelanggan menurut jumlah unit" items={m.categories} /><div className={`${paper} p-5`}><h2 className="text-lg font-extrabold">Status pembayaran</h2><div className="mt-4 grid gap-3">{[["Terverifikasi", m.transactions.filter((t) => t.status === "Terverifikasi").length], ["Menunggu verifikasi", waiting], ["Ditolak", m.transactions.filter((t) => t.status === "Ditolak").length]].map(([label, count]) => <div className="flex items-center justify-between border-b border-black/5 pb-2.5" key={label}><Pill>{String(label)}</Pill><b>{count}</b></div>)}</div></div></div>
    <div className="mb-3 mt-6 flex items-center justify-between gap-3"><h2 className="text-lg font-extrabold">Pesanan terbaru</h2><Link to="/admin/orders" className={secondary}>Lihat pesanan <Glyph name="arrow" /></Link></div>
    <Table label="Pesanan terbaru" headings={["Pesanan", "Pelanggan", "Tanggal", "Status"]} rows={m.orders.slice(0, 5).map((order) => [<b>{order.id}</b>, data.customers.find((c) => c.id === order.customerId)?.name ?? "Pelanggan", dateText(order.date), <Pill>{order.status}</Pill>])} />
  </>;
}

export function Reports({ data }: { data: Data }) {
  const { range, filter } = useRange();
  const [group, setGroup] = useState("week");
  const m = metrics(data, range);
  const rows = reportTimeline(data, range, group);
  const headings = ["Periode", "Penjualan", "Pengeluaran", "Arus kas bersih", "Pesanan"];
  function exportExcel() {
    downloadSalesWorkbook([
      headings, ...rows.map((r) => [r.from === r.to ? r.from : `${r.from} – ${r.to}`, r.sales, r.expense, r.income - r.expense, r.orders.length]),
      ["Total", m.sales, m.expense, m.income - m.expense, m.orders.length], [],
      ["Produk terlaris", "Unit"], ...m.products,
      [], ["Kategori terlaris", "Unit"], ...m.categories,
    ], `laporan-penjualan-nexora_${range.from}_${range.to}.xlsx`);
  }
  return <>
    <PageTitle marker="Keuangan" title="Laporan Penjualan" description="Bandingkan penjualan, biaya, dan arus kas, lalu ekspor periode yang sedang ditampilkan." action={<div className="flex flex-wrap gap-2 print:hidden"><button type="button" className={secondary} onClick={() => window.print()}><Glyph name="download" /> Cetak / PDF</button><button type="button" className={secondary} onClick={exportExcel}><Glyph name="download" /> Unduh Excel</button></div>} />
    <div className="mb-5 flex flex-wrap items-center gap-3 print:hidden">{filter}<select aria-label="Pengelompokan laporan" className={secondary} value={group} onChange={(e) => setGroup(e.target.value)}><option value="day">Harian</option><option value="week">Mingguan</option><option value="month">Bulanan</option><option value="year">Tahunan</option></select></div>
    <div className="mb-4"><RangeLabel range={range} /></div><Trend data={data} range={range} />
    <div className="my-5 grid gap-4 lg:grid-cols-2"><Ranking title="Produk terlaris" subtitle="Unit pesanan yang dibayar" items={m.products} /><Ranking title="Kategori terlaris" subtitle="Unit pesanan yang dibayar" items={m.categories} /></div>
    <Table label="Rekap penjualan" headings={headings} rows={rows.map((r) => [r.from === r.to ? dateText(r.from) : `${dateText(r.from)} – ${dateText(r.to)}`, money(r.sales), money(r.expense), <b>{money(r.income - r.expense)}</b>, r.orders.length])} />
  </>;
}
