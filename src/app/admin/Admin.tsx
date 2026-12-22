import { useEffect, useState } from "react";
import { Link, Navigate, NavLink, useNavigate, useParams } from "react-router";
import { api, type User } from "../commerce";
import { sections, type Section } from "./data";
import { Customers, Finance, Orders, Products, Promotions, Transactions, WebsiteSettings } from "./Manage";
import { Dashboard, Reports } from "./Overview";
import { useDemoData } from "./store";
import { Glyph } from "./ui";
import { RealDashboard, RealFinance, RealReports, RealTransactions } from "./Real";
import { RealCustomers, RealOrders } from "./Remote";
import { useMockData } from "../../services/sessionStorage";

export function AdminLogin() {
  return <Navigate replace to="/login?next=%2Fadmin%2Fdashboard" />;
}

export function AdminRoute() {
  const { section = "dashboard" } = useParams();
  const data = useDemoData();
  const [session, setSession] = useState<User | null | undefined>(undefined);
  useEffect(() => {
    let active = true;
    api.session().then(({ user }) => { if (active) setSession(user); }).catch(() => { if (active) setSession(null); });
    return () => { active = false; };
  }, []);
  if (session === undefined) return null;
  if (!session) return <Navigate replace to="/login?next=%2Fadmin%2Fdashboard" />;
  if (session.role !== "admin") return <Navigate replace to="/" />;
  const spec = sections.find(([key]) => key === section);
  if (!spec) return <Navigate replace to="/admin/dashboard" />;
  return <AdminShell name={session.name} section={spec[0]} title={spec[1]} brand={data.settings.brand} logo={data.settings.logo}>
    <SectionContent key={spec[0]} section={spec[0]} name={session.name} />
  </AdminShell>;
}
function SectionContent({ section, name }: { section: Section; name: string }) {
  const data = useDemoData();
  switch (section) {
    case "orders": return useMockData ? <Orders data={data} /> : <RealOrders />;
    case "products": return <Products data={data} />;
    case "customers": return useMockData ? <Customers data={data} /> : <RealCustomers />;
    case "promotions": return <Promotions data={data} />;
    case "finance": return useMockData ? <Finance data={data} /> : <RealFinance />;
    case "reports": return useMockData ? <Reports data={data} /> : <RealReports />;
    case "transactions": return useMockData ? <Transactions data={data} /> : <RealTransactions />;
    case "settings": return <WebsiteSettings settings={data.settings} />;
    default: return useMockData ? <Dashboard data={data} name={name.split(" ")[0]} /> : <RealDashboard name={name.split(" ")[0]} />;
  }
}

function AdminShell({ name, section, title, brand, logo, children }: { name: string; section: Section; title: string; brand: string; logo: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const navigate = useNavigate();
  const menu = sections;
  const groups = [...new Set(menu.map((item) => item[2]))];
  const initials = name.split(" ").slice(0, 2).map((part) => part[0]).join("");
  useEffect(() => { window.scrollTo(0, 0); }, [section]);
  return <div className="min-h-[100dvh] bg-[#f5f7f3] text-[#161e17]">
    {open && <button type="button" onClick={() => setOpen(false)} aria-label="Tutup navigasi" className="fixed inset-0 z-30 bg-black/40 lg:hidden print:hidden" />}
    <aside id="admin-sidebar" className={`fixed inset-y-0 left-0 z-40 flex w-[min(264px,85vw)] flex-col border-r border-[#e0e5de] bg-white transition-transform motion-reduce:transition-none ${open ? "translate-x-0" : "invisible -translate-x-full lg:visible"} lg:w-[241px] lg:translate-x-0 print:hidden`} onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}>
      <div className="flex min-h-[72px] items-center gap-3 border-b border-[#e7ebe6] px-5"><span className="grid size-[38px] shrink-0 place-items-center overflow-hidden rounded-xl bg-[#4EFF6B] text-lg font-extrabold text-black">{logo ? <img src={logo} alt="" className="size-full object-cover" onError={(e) => { e.currentTarget.hidden = true; }} /> : "N"}</span><p className="min-w-0 truncate text-base font-extrabold tracking-tight">{brand || "NEXORA"}</p><button className="ml-auto grid size-11 shrink-0 place-items-center lg:hidden" onClick={() => setOpen(false)} aria-label="Tutup menu"><Glyph name="close" /></button></div>
      <nav aria-label="Menu admin" className="flex-1 overflow-y-auto px-3 py-4">
        {groups.map((group) => <div key={group} className="mb-4"><p className="mb-1.5 px-3 text-sm font-bold text-[#535d52]">{group}</p><ul className="space-y-0.5">{menu.filter((item) => item[2] === group).map(([key, label, , icon]) => <li key={key}><NavLink to={`/admin/${key}`} onClick={() => setOpen(false)} className={({ isActive }) => `flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-sm ${isActive ? "bg-[#e5fae6] font-extrabold text-[#173821]" : "font-semibold text-[#3e493e] hover:bg-[#f3f6f1]"}`}><Glyph name={icon} />{label}</NavLink></li>)}</ul></div>)}
      </nav>
      <div className="border-t border-[#e7ebe6] p-3">{logoutError && <p role="alert" className="px-2 pb-2 text-sm text-red-800">{logoutError}</p>}<Link to="/" className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-bold hover:bg-[#f3f6f1]"><Glyph name="external" /> Lihat toko</Link><button type="button" className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-sm font-bold hover:bg-[#f3f6f1]" onClick={() => { setLogoutError(""); void api.logout().then(() => navigate("/login", { replace: true })).catch((error: unknown) => setLogoutError(error instanceof Error ? error.message : "Tidak dapat keluar.")); }}><Glyph name="logout" /> Keluar</button></div>
    </aside>
    <div className="min-w-0 lg:pl-[241px] print:!pl-0">
      <header className="sticky top-0 z-20 flex min-h-[72px] flex-wrap items-center justify-between gap-2 border-b border-[#e1e5de] bg-white px-4 sm:px-6 xl:px-8 print:hidden">
        <div className="flex items-center gap-2"><button type="button" className="grid size-11 place-items-center rounded-lg hover:bg-[#f3f6f1] lg:hidden" aria-label="Buka menu admin" aria-expanded={open} aria-controls="admin-sidebar" onClick={() => setOpen(!open)}><Glyph name="menu" /></button><p className="text-sm font-bold"><span className="hidden text-[#515b50] sm:inline">Ruang kerja <span className="px-2">/</span></span>{title}</p></div>
        <div className="flex items-center gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#FFB3DE] text-sm font-extrabold text-[#51263e]" aria-label={name}>{initials}</span><p className="hidden text-sm font-extrabold md:block">{name}</p></div>
      </header>
      <main key={section} className="mx-auto max-w-[1580px] px-4 py-6 sm:px-6 xl:px-8 print:p-0">{children}{useMockData && <footer className="mt-7 border-t border-[#e1e5de] py-4 text-sm text-[#515b50] print:hidden">Data contoh · Perubahan hanya disimpan dalam sesi tab ini.</footer>}</main>
    </div>
  </div>;
}
