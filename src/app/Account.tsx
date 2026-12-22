import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useOutletContext, useSearchParams } from "react-router";
import { api, type CheckoutOrder, type User } from "./commerce";
import { demoProofLink } from "./admin/customer-demo";
import { useDemoData } from "./admin/store";
import { dateText } from "./admin/model";
import { useMockData } from "../services/sessionStorage";

type Mode = "login" | "register" | "forgot" | "reset";
const title = { login: "Masuk ke NEXORA", register: "Buat akun NEXORA", forgot: "Lupa kata sandi?", reset: "Buat kata sandi baru" };
const button = { login: "Login", register: "Daftar", forgot: "Kirim tautan reset", reset: "Simpan kata sandi" };
export const statusLabels = { pending: "Menunggu pembayaran", verification: "Menunggu verifikasi", paid: "Pembayaran terverifikasi", processing: "Diproses", shipped: "Dikirim", completed: "Selesai", cancelled: "Dibatalkan", rejected: "Pembayaran ditolak" };
const demoMoney = new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 });

export function AccountPage({ mode }: { mode: Mode }) {
  const { user, setUser } = useOutletContext<{ user: User | null; setUser: (user: User | null) => void }>();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get("token");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [orders, setOrders] = useState<CheckoutOrder[]>([]);
  const [history, setHistory] = useState("");
  const [proof, setProof] = useState("");
  const { orders: sharedOrders, transactions } = useDemoData();
  const resumeCheckout = params.get("kembali") === "checkout";
  const product = params.get("pesan");
  const requestedDestination = params.get("next") || "";
  const continueTo = resumeCheckout ? "/checkout" : product ? `/produk?${new URLSearchParams({ pesan: product })}` : requestedDestination || "/login";
  const resumeQuery = resumeCheckout ? "?kembali=checkout" : product ? `?${new URLSearchParams({ pesan: product })}` : "";
  useEffect(() => {
    if (!user || user.role === "admin" || mode !== "login") return;
    let current = true;
    api.history().then((data) => { if (current) { setOrders(data); setHistory(data.length ? "" : "Belum ada transaksi."); } }).catch(() => { if (current) setHistory("Riwayat transaksi belum dapat dimuat."); });
    return () => { current = false; };
  }, [user, mode, sharedOrders, transactions]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "").trim().toLowerCase();
    const name = String(data.get("name") ?? "").trim();
    const password = String(data.get("password") ?? "");
    const passwordConfirmation = String(data.get("confirm") ?? "");
    setError(""); setNotice("");
    if (mode === "register" && name.length < 2) { setError("Masukkan nama lengkap yang valid."); return; }
    if ((mode === "register" || mode === "reset") && password !== data.get("confirm")) {
      setError("Konfirmasi kata sandi tidak cocok."); return;
    }
    setBusy(true);
    try {
      if (mode === "login") {
        const result = await api.login({ email, password });
        if (result.user.role === "admin") {
          navigate(continueTo.startsWith("/admin/") ? continueTo : "/admin/dashboard", { replace: true });
          return;
        }
        setUser(result.user);
        if (continueTo && !continueTo.startsWith("/admin/")) navigate(continueTo, { replace: true });
      } else if (mode === "register") {
        await api.register({ name, email, password });
        setUser((await api.login({ email, password })).user);
        navigate(continueTo, { replace: true });
      } else if (mode === "forgot") {
        await api.forgot(email);
        setNotice("Jika email terdaftar, tautan reset akan dikirim. Periksa juga folder spam.");
      } else if (token) {
        await api.reset(token, password);
        setUser(null);
        navigate("/login?direset=1", { replace: true });
      }
    } catch (err) { setError(err instanceof Error ? err.message : "Terjadi kesalahan."); }
    finally { setBusy(false); }
  }

  const newPassword = mode === "register" || mode === "reset";
  async function sendProof(id: string, simulated: boolean) {
    setProof(id); setError("");
    try { const next = await api.demoProof(id, simulated); setOrders((current) => current.map((item) => item.id === next.id ? next : item)); }
    catch (err) { setError((err as Error).message); }
    finally { setProof(""); }
  }
  return <section className="mx-auto w-full max-w-lg px-5 pb-28 pt-12 sm:pt-16">
    <p className="section-kicker">Akun NEXORA</p>
    <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">{user && mode === "login" ? "Akun saya" : title[mode]}</h1>
    {user && mode === "login" ? <div className="mt-6 space-y-4 rounded-2xl border border-black/10 p-5">
      <p className="font-bold">{user.name}</p><p className="break-all text-sm text-[#5E5A5A]">{user.email}</p>
      {user.role === "admin" ? <Link to="/admin/dashboard" className="btn-secondary inline-flex min-h-11 items-center">Kembali ke admin</Link> : <>
      <h2 className="border-t border-black/10 pt-4 font-extrabold">Riwayat transaksi</h2>
      {history && <p role="status" className="text-sm text-[#5E5A5A]">{history}</p>}
      {orders.map((order) => order.demo ? <article key={order.id} className="space-y-2 rounded-xl border border-black/10 p-3 text-sm">
        <div className="flex flex-wrap justify-between gap-2"><b className="break-all">{order.id}</b><span>{order.demo.fulfillment}</span></div>
        <p className="text-[#5E5A5A]">{order.demo.items}</p>
        <p>{dateText(order.demo.date)} · Estimasi {demoMoney.format(order.totals.total)}</p>
        <p><b>{order.demo.paymentLabel}</b>{order.status !== "cancelled" && <> · Sisa pembayaran {demoMoney.format(order.demo.outstanding)}</>}</p>
        <details><summary className="flex min-h-11 cursor-pointer items-center font-bold underline">Detail pembayaran dan status</summary>
          {order.demo.payments.length > 0 && <ul className="space-y-2">{order.demo.payments.map((item) => <li key={item.id}>{item.id} · {demoMoney.format(item.amount)} · {item.status}</li>)}</ul>}
          <ol className="mt-2 space-y-2 text-[#5E5A5A]">{order.demo.history.map((item, index) => <li key={index}>{dateText(item.date)} · {item.message}</li>)}</ol>
        </details>
        {order.demo.proofAmount > 0 && <div className="flex flex-wrap gap-2">
          <p className="w-full">Nominal bukti: {demoMoney.format(order.demo.proofAmount)}. Lampirkan bukti manual di WhatsApp atau gunakan bukti contoh.</p>
          <a href={demoProofLink(order.id, order.demo.proofAmount)} target="_blank" rel="noreferrer" className="btn-secondary min-h-11">Buka WhatsApp</a>
          <button disabled={!!proof} className="btn-secondary min-h-11 disabled:opacity-60" onClick={() => sendProof(order.id, false)}>Saya sudah mengirim bukti</button>
          {useMockData && <button disabled={!!proof} className="btn-secondary min-h-11 disabled:opacity-60" onClick={() => sendProof(order.id, true)}>Kirim bukti contoh</button>}
        </div>}
      </article> : <div key={order.id} className="flex flex-wrap justify-between gap-2 text-sm"><b>{order.id}</b><span>{statusLabels[order.status]}</span></div>)}
      </>}
      <button disabled={busy} className="btn-secondary min-h-11 disabled:opacity-60" onClick={async () => {
        setBusy(true); setError("");
        try { await api.logout(); setUser(null); } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
      }}>Keluar</button>
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    </div> : <>
      {(mode === "login" || mode === "register") && <p className="mt-3 text-sm text-[#5E5A5A]">{import.meta.env.VITE_USE_MOCK === "true" ? "Mode simulasi aktif. Gunakan akun contoh, bukan kredensial pribadi." : "Masuk dengan akun pelanggan atau admin. Hak akses ditentukan oleh server."}</p>}
      {mode === "forgot" && <p className="mt-3 text-sm leading-6 text-[#5E5A5A]">Masukkan email akun Anda untuk meminta tautan reset.</p>}
      {mode === "reset" && !token ? <p className="mt-5 text-sm">Tautan reset diperlukan. <Link to="/lupa-password" className="font-bold underline">Minta tautan baru</Link>.</p> :
        <form onSubmit={submit} className="mt-6 grid gap-4 rounded-2xl border border-black/10 p-5 sm:p-7">
          {mode === "register" && <label className="grid gap-2 text-sm font-bold">Nama lengkap<input name="name" className="field min-h-11" autoComplete="name" required minLength={2} maxLength={120} /></label>}
          {mode !== "reset" && <label className="grid gap-2 text-sm font-bold">Email<input name="email" className="field min-h-11" type="email" autoComplete="email" required maxLength={254} /></label>}
          {mode !== "forgot" && <div>
            <label htmlFor="account-password" className="text-sm font-bold">Kata sandi{mode === "reset" ? " baru" : ""}</label>
            <div className="relative mt-2"><input id="account-password" name="password" className="field min-h-11 !pr-28" type={show ? "text" : "password"} autoComplete={newPassword ? "new-password" : "current-password"} minLength={newPassword ? 12 : undefined} maxLength={128} required aria-describedby={newPassword ? "password-help" : undefined} />
              <button type="button" className="absolute inset-y-0 right-0 min-h-11 px-3 text-sm font-bold" onClick={() => setShow(!show)}>{show ? "Sembunyikan" : "Tampilkan"}</button></div>
            {newPassword && <p id="password-help" className="mt-2 text-sm text-[#5E5A5A]">Gunakan minimal 12 karakter.</p>}
          </div>}
          {newPassword && <label className="grid gap-2 text-sm font-bold">Konfirmasi kata sandi<input name="confirm" type={show ? "text" : "password"} className="field min-h-11" autoComplete="new-password" required maxLength={128} /></label>}
          {mode === "login" && <Link to="/lupa-password" className="flex min-h-11 w-fit items-center text-sm font-bold underline">Lupa Password?</Link>}
          {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
          {(notice || params.has("terdaftar") || params.has("direset")) && <p role="status" className="text-sm">{notice || (params.has("terdaftar") ? "Pendaftaran berhasil. Silakan masuk." : "Kata sandi diperbarui. Silakan masuk kembali.")}</p>}
          <button type="submit" disabled={busy} className="btn-primary min-h-11 disabled:opacity-60">{busy ? "Memproses…" : button[mode]}</button>
        </form>}
      <div className="mt-3 flex min-h-11 items-center gap-2 text-sm">{mode === "login" ? <>Belum punya akun? <Link className="font-bold underline" to={`/daftar${resumeQuery}`}>Sign Up</Link></> : <Link className="font-bold underline" to={`/login${resumeQuery}`}>Kembali ke login</Link>}</div>
    </>}
  </section>;
}
