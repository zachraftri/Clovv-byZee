import { useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { dateText, type Range } from "./model";

const icons: Record<string, string> = {
  grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  bag: "M4 7h16l1 14H3z M9 9V6a3 3 0 0 1 6 0v3",
  box: "m3 7 9-4 9 4v10l-9 4-9-4z M3 7l9 4 9-4m-9 4v10 M7.5 5 17 9",
  people: "M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m19 0v-2a4 4 0 0 0-3-4 M13 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0m4-3a3.5 3.5 0 0 1 0 7",
  tag: "M3 3h9l9 9-9 9-9-9z M7.5 7.5h.01",
  wallet: "M20 8H4a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2m-2-8V5L4 8m18 4h-6v4h6z",
  chart: "M3 3v18h18 M8 16v-4m5 4V8m5 8V5",
  activity: "M3 12h4l3-7 4 14 3-7h4",
  shield: "m12 2 8 4v6c0 5-5 8-8 10-3-2-8-5-8-10V6z m-4 10 3 3 5-5",
  settings: "M4 7h16m-16 10h16 M8 4v6m8 4v6",
  calendar: "M4 5h16v16H4z M4 10h16M8 3v4m8-4v4",
  search: "M16 16l5 5m-3-10a7 7 0 1 1-14 0 7 7 0 0 1 14 0",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  external: "M7 17 17 7M7 7h10v10",
  plus: "M12 5v14M5 12h14",
  close: "m6 6 12 12M18 6 6 18",
  menu: "M4 6h16M4 12h16M4 18h16",
  check: "m5 12 4 4L19 6",
  clock: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 6v6l4 2",
  logout: "M10 4H4v16h6m-1-8h12m-4-4 4 4-4 4",
  download: "M12 4v11m-4-4 4 4 4-4M4 16v4h16v-4",
  lock: "M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3m-4 2v4",
};
export function Glyph({ name, className = "" }: { name: string; className?: string }) {
  return <svg aria-hidden="true" className={`size-[19px] shrink-0 ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name] ?? icons.grid} /></svg>;
}
export const control = "min-h-11 min-w-0 rounded-lg border border-[#dbdfd9] bg-white px-3 py-2 text-sm text-[#222622] focus-visible:outline-black";
export const secondary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[#d8ded6] bg-white px-3 py-2 text-sm font-bold hover:bg-[#f2f4f1] disabled:opacity-60";
export const primary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-black/10 bg-[#4EFF6B] px-4 py-2 text-sm font-extrabold text-black hover:bg-[#85ff98] disabled:opacity-60";
export const paper = "rounded-2xl border border-[#e1e5de] bg-white shadow-[0_1px_2px_#17211508]";
export function PageTitle({ marker, title, description, action }: { marker: string; title: string; description: string; action?: ReactNode }) {
  return <header className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><p className="mb-2 text-sm font-bold text-[#515b50]">{marker}</p><h1 className="text-3xl font-extrabold tracking-[-.045em] sm:text-4xl">{title}</h1><p className="mt-2 max-w-[62ch] text-sm leading-6 text-[#515b50]">{description}</p></div>{action}</header>;
}
export function Pill({ children }: { children: string }) {
  const tone = /Selesai|Terverifikasi|Aktif|Akses dikirim|Pemasukan|Owner/.test(children) ? "bg-[#e5f7e8] text-[#214729]" :
    /Dibatalkan|Ditolak|Pengeluaran|Nonaktif/.test(children) ? "bg-[#ffe8ef] text-[#773449]" :
      /Menunggu|Diproses|Sedang/.test(children) ? "bg-[#f5ecdb] text-[#5e4822]" : "bg-[#edf0ec] text-[#394439]";
  return <span className={`inline-flex max-w-full rounded-full px-2.5 py-1 text-xs font-bold ${tone}`}>{children}</span>;
}
export function Table({ headings, rows, empty = "Tidak ada data yang cocok.", label }: { headings: string[]; rows: ReactNode[][]; empty?: string; label: string }) {
  return <div className={`${paper} overflow-x-auto`} role="region" aria-label={label} tabIndex={0}><table className="w-full min-w-[600px] text-left text-sm">
    <thead className="bg-[#f6f8f4] text-[#456046]"><tr>{headings.map((h) => <th key={h} scope="col" className="px-4 py-3.5 font-bold">{h}</th>)}</tr></thead>
    <tbody className="divide-y divide-[#edf0ec]">{rows.map((row, i) => <tr key={i} className="hover:bg-[#fafbf9]">{row.map((cell, j) => <td key={j} className="px-4 py-2.5 align-middle">{cell}</td>)}</tr>)}</tbody>
  </table>{!rows.length && <p className="p-7 text-center text-sm text-[#515b50]">{empty}</p>}</div>;
}
export function Search({ value, set, placeholder }: { value: string; set: (value: string) => void; placeholder: string }) {
  return <label className="relative inline-flex w-full max-w-sm items-center"><Glyph name="search" className="pointer-events-none absolute left-3 text-[#515b50]" /><input type="search" className={`${control} w-full pl-10`} value={value} onChange={(e) => set(e.target.value)} aria-label={placeholder} placeholder={placeholder} /></label>;
}
export function DateFilter({ period, setPeriod, range, setRange }: { period: string; setPeriod: (period: string) => void; range: Range; setRange: (range: Range) => void }) {
  return <div className="flex flex-wrap items-center gap-2"><div className="relative flex items-center"><Glyph name="calendar" className="pointer-events-none absolute left-3" />
    <select aria-label="Periode laporan" value={period} onChange={(e) => setPeriod(e.target.value)} className={`${control} pl-10 pr-6`}><option value="today">Hari ini</option><option value="week">7 hari terakhir</option><option value="month">30 hari terakhir</option><option value="year">12 bulan terakhir</option><option value="custom">Tanggal kustom</option></select></div>
    {period === "custom" && <div className="flex flex-wrap items-center gap-2"><input aria-label="Tanggal mulai" type="date" className={control} value={range.from} max={range.to} onChange={(e) => { if (e.target.value && e.target.value <= range.to) setRange({ ...range, from: e.target.value }); }} /><input aria-label="Tanggal akhir" type="date" className={control} value={range.to} min={range.from} onChange={(e) => { if (e.target.value && e.target.value >= range.from) setRange({ ...range, to: e.target.value }); }} /></div>}
  </div>;
}
export function RangeLabel({ range }: { range: Range }) {
  return <span className="text-sm text-[#515b50]">{dateText(range.from)}{range.from !== range.to ? ` – ${dateText(range.to)}` : ""}</span>;
}
export function Dialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const current = dialog.current;
    current?.showModal();
    return () => { current?.close(); };
  }, []);
  return <dialog ref={dialog} aria-label={title} onCancel={(e) => { e.preventDefault(); close(); }} className="fixed inset-0 m-auto max-h-[88dvh] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-2xl border border-black/10 bg-white p-5 shadow-xl backdrop:bg-black/45 sm:p-6">
    <div className="mb-5 flex items-center justify-between gap-3"><h2 className="text-xl font-extrabold">{title}</h2><button onClick={close} className={`${secondary} !size-11 !p-0`} aria-label="Tutup dialog"><Glyph name="close" /></button></div>{children}
  </dialog>;
}
export type Field = { name: string; label: string; type?: string; options?: readonly string[]; min?: number; max?: number; optional?: boolean; hint?: string };
export function Fields({ fields, values }: { fields: Field[]; values: Record<string, unknown> }) {
  return <div className="grid gap-4 sm:grid-cols-2">{fields.map((field) => {
    const value = String(values[field.name] ?? (field.options?.[0] ?? ""));
    return <label key={field.name} className={`grid content-start gap-1.5 text-sm font-bold ${field.type === "textarea" ? "sm:col-span-2" : ""}`}>{field.label}
      {field.options ? <select name={field.name} className={control} defaultValue={value}>{field.options.map((option) => <option key={option}>{option}</option>)}</select> : field.type === "textarea" ? <textarea name={field.name} className={`${control} min-h-24`} defaultValue={value} required={!field.optional} /> : <input name={field.name} type={field.type ?? "text"} className={control} defaultValue={value} min={field.min} max={field.max} required={!field.optional} />}
      {field.hint && <span className="font-normal text-[#515b50]">{field.hint}</span>}</label>;
  })}</div>;
}
export function Editor({ title, close, fields, values, save, children }: { title: string; close: () => void; fields: Field[]; values: Record<string, unknown>; save: (form: FormData) => void; children?: ReactNode }) {
  return <Dialog title={title} close={close}><form onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); save(new FormData(e.currentTarget)); }}>
    <Fields fields={fields} values={values} />{children}<div className="mt-5 flex flex-wrap justify-end gap-2"><button type="button" className={secondary} onClick={close}>Batal</button><button type="submit" className={primary}>Simpan perubahan</button></div>
  </form></Dialog>;
}
