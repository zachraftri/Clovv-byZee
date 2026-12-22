import { FormEvent, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
} from "react-router";
import { HeroCarousel } from "./HeroCarousel";
import { statusLabels } from "./Account";
import { demoProofLink } from "./admin/customer-demo";
import { useMockData } from "../services/sessionStorage";
import { useDemoData } from "./admin/store";
import { api, DP, FIRST_PURCHASE_PERCENT, lineAmount, previewPromo, summarize, type CartItem, type CheckoutOrder, type ProductId, type Promo, type Totals, type User } from "./commerce";

const CONFIG = { dpPercentage: DP, whatsapp: "6285808899592" };
type Category = "all" | "app" | "design" | "video";
type OrderMode = "cart" | "buy";
type Draft = { id: string; items: CartItem[]; source: "cart" | "direct"; order?: CheckoutOrder; customer?: CartItem["customer"] };
type Context = {
  openOrder: (productId: ProductId, mode: OrderMode) => void;
  openCart: () => void;
  draft: Draft | null;
  setDraft: React.Dispatch<React.SetStateAction<Draft | null>>;
  removePaid: (ids: string[]) => void;
  user: User | null;
  setUser: (user: User | null) => void;
  promo: Promo;
};

const rupiah = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);

const appPrices = {
  canva: [["1 Hari", 3000], ["3 Hari", 5000], ["7 Hari", 7000], ["1 Bulan", 10000], ["2 Bulan", 12000], ["3 Bulan", 15000], ["4 Bulan", 18000], ["5 Bulan", 22000], ["6 Bulan", 25000], ["1 Tahun · Garansi Penuh", 30000]] as [string, number][],
  netflix1p1u: [["1 Hari", 6000], ["3 Hari", 12000], ["1 Minggu", 18000], ["1 Bulan", 40000]] as [string, number][],
  netflix1p2u: [["1 Hari", 5000], ["3 Hari", 8000], ["1 Minggu", 15000], ["2 Minggu", 22000], ["1 Bulan", 28000]] as [string, number][],
  zoom: [["1 Hari", 5000], ["3 Hari", 8000], ["7 Hari", 14000], ["2 Minggu", 20000], ["1 Bulan", 30000]] as [string, number][],
};
const designPrices = [["Feed Media Sosial", 60000], ["Carousel Media Sosial", 40000], ["Poster / Flyer", 130000], ["Banner", 180000], ["Sertifikat / E-Sertifikat", 45000], ["Company Profile / Booklet", 200000]] as [string, number][];
const videoPrices = [["2–3 Menit", 50000], ["4–5 Menit", 75000], ["6–7 Menit", 95000], ["8–9 Menit", 115000], ["10 Menit", 125000]] as [string, number][];
const products: { id: ProductId; name: string; category: Category; badge: string; price: number; image: string; description: string }[] = [
  { id: "canva", name: "Canva Premium", category: "app", badge: "APP PREMIUM", price: 3000, image: "/assets/canva.jpeg", description: "Akses fitur premium Canva untuk desain dan produktivitas harian." },
  { id: "netflix", name: "Netflix Premium", category: "app", badge: "APP PREMIUM", price: 5000, image: "/assets/netflix.jpeg", description: "Pilihan profil privat dengan durasi yang fleksibel sesuai kebutuhan." },
  { id: "zoom", name: "Zoom Pro", category: "app", badge: "APP PREMIUM", price: 5000, image: "/assets/zoom.jpeg", description: "Pertemuan lebih leluasa untuk kelas, pekerjaan, dan acara daring." },
  { id: "design", name: "Jasa Desain Grafis", category: "design", badge: "JASA DESAIN", price: 40000, image: "/assets/design.jpeg", description: "Desain visual yang disesuaikan dengan kebutuhan dan identitas Anda." },
  { id: "video", name: "Jasa Edit Video", category: "video", badge: "JASA EDIT VIDEO", price: 50000, image: "/assets/video.jpeg", description: "Editing rapi untuk konten, tugas, promosi, dan berbagai kebutuhan lain." },
];

function Icon({ name, size = 20, className = "" }: { name: "arrow" | "cart" | "person" | "menu" | "close" | "search" | "check" | "whatsapp" | "minus" | "plus" | "trash" | "edit" | "chevron"; size?: number; className?: string }) {
  const paths: Record<string, ReactNode> = {
    arrow: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
    cart: <><circle cx="9" cy="20" r="1" /><circle cx="19" cy="20" r="1" /><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.6L21 8H6" /></>,
    person: <><circle cx="12" cy="7.5" r="3.5" /><path d="M4.5 21v-1.5a5 5 0 0 1 5-5h5a5 5 0 0 1 5 5V21" /></>,
    menu: <path d="M4 7h16M4 12h16M4 17h16" />,
    close: <path d="m6 6 12 12M18 6 6 18" />,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    whatsapp: <><path d="M20.5 11.8a8.5 8.5 0 0 1-12.6 7.5L3 21l1.6-4.7a8.5 8.5 0 1 1 15.9-4.5Z" /><path d="M8.2 8.1c.3-.7.6-.7.9-.7h.4c.2 0 .4.1.5.4l.8 1.8c.1.3.1.5-.1.7l-.6.7c-.2.2-.1.4 0 .6.7 1.2 1.6 2.1 2.8 2.7.2.1.4.1.6-.1l.8-.9c.2-.2.4-.3.7-.1l1.8.9c.3.1.4.3.4.5 0 .3-.2 1.4-.9 1.9-.5.4-1.3.7-2.1.5-1-.2-2.4-.7-4-2.1-1.2-1.1-2.2-2.4-2.8-3.7-.7-1.5-.1-2.6.8-3.1Z" /></>,
    minus: <path d="M5 12h14" />,
    plus: <path d="M12 5v14M5 12h14" />,
    trash: <><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13" /></>,
    edit: <><path d="M12 20h9" /><path d="m16.5 3.5 4 4L8 20H4v-4Z" /></>,
    chevron: <path d="m9 18 6-6-6-6" />,
  };
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function Brand() {
  return <Link to="/" className="text-[22px] font-extrabold tracking-[-.04em] text-[#4EFF6B]" aria-label="Beranda NEXORA">NEXORA</Link>;
}

function AccountLink({ user, onClick }: { user: User | null; onClick?: () => void }) {
  return <NavLink to="/login" aria-label={user ? "Buka akun" : "Masuk ke akun"} onClick={onClick} className="grid size-11 place-items-center rounded-full text-[#5E5A5A] hover:bg-black/5 aria-[current=page]:bg-black/10"><Icon name="person" size={22} /></NavLink>;
}

export function Layout() {
  const [guestCart, setGuestCart] = useState<CartItem[]>([]);
  const [accountCart, setAccountCart] = useState<{ owner: string; items: CartItem[] } | null>(null);
  const [user, changeUser] = useState<User | null>(null);
  const [promo, setPromo] = useState<Promo>(previewPromo);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [excluded, setExcluded] = useState<string[]>([]);
  const [selected, setSelected] = useState<{ id: ProductId; mode: OrderMode; edit?: CartItem } | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [productOpen, setProductOpen] = useState(false);
  const [toast, setToast] = useState("");
  const location = useLocation();
  const navigate = useNavigate();
  const orders = useDemoData().orders;
  const [cartProblem, setCartProblem] = useState("");
  const [cartAttempt, setCartAttempt] = useState(0);
  const [cartDirty, markCartDirty] = useState(false);
  const userId = user?.id;
  const savedCart = userId ? accountCart?.owner === userId ? accountCart.items : [] : guestCart;
  const checkoutIds = new Set(draft?.source === "cart" ? draft.items.map((item) => item.id) : []);
  const cart = savedCart.filter((item) => !item.reserved && !checkoutIds.has(item.id));
  const syncingCart = !!userId && accountCart?.owner !== userId;

  useEffect(() => {
    let active = true;
    api.session().then(({ user }) => { if (active) changeUser(user); }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setPromo({ ...previewPromo });
    api.promo().then((value) => { if (active) setPromo({ ...value, paidOrderCount: userId ? value.paidOrderCount : null }); }).catch(() => {});
    return () => { active = false; };
  }, [userId, orders]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    setCartProblem("");
    api.cart().then(async (items) => {
      if (!active) return;
      const merged = [...items, ...guestCart.filter((entry) => !items.some((item) => item.id === entry.id))];
      if (guestCart.length) await api.saveCart(merged);
      if (active) { setAccountCart({ owner: userId, items: merged }); setGuestCart([]); }
    })
      .catch(() => { if (active) setCartProblem("Keranjang akun belum dapat dimuat."); });
    return () => { active = false; };
  }, [userId, cartAttempt]);

  useEffect(() => {
    if (!userId || cartDirty || guestCart.length) return;
    let active = true;
    api.cart().then((items) => { if (active) setAccountCart({ owner: userId, items }); }).catch(() => {});
    return () => { active = false; };
  }, [orders, userId, cartDirty, guestCart.length]);

  useEffect(() => {
    if (!cartDirty || !userId || accountCart?.owner !== userId) return;
    let active = true;
    const timer = window.setTimeout(() => {
      api.saveCart(accountCart.items).then(() => { if (active) { markCartDirty(false); setCartProblem(""); } })
        .catch(() => { if (active) setCartProblem("Perubahan keranjang belum tersimpan di akun."); });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [cartDirty, accountCart, userId]);

  function setUser(next: User | null) {
    if (user?.id !== next?.id) {
      setExcluded([]); setAccountCart(null); markCartDirty(false); setCartProblem("");
      if (user || draft?.order) setDraft(null);
    }
    changeUser(next);
  }

  function setCart(update: (old: CartItem[]) => CartItem[]) {
    if (!userId) { setGuestCart(update); return; }
    setAccountCart((current) => current?.owner === userId ? { ...current, items: update(current.items) } : current);
    markCartDirty(true);
  }

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    setMenuOpen(false);
    setProductOpen(false);
  }, [location.pathname]);

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2400);
  };
  const completeOrder = (item: CartItem, mode: OrderMode) => {
    setSelected(null);
    if (user?.role === "admin") { notify("Tidak dapat memesan"); return; }
    if (mode === "cart") {
      setCart((current) => selected?.edit ? current.map((entry) => entry.id === selected.edit?.id ? item : entry) : [...current, item]);
      if (selected?.edit) setCartOpen(true);
      notify(selected?.edit ? "Pesanan diperbarui" : `${item.name} dimasukkan ke keranjang`);
    } else {
      startCheckout([item], "direct");
    }
  };
  function startCheckout(items: CartItem[], source: Draft["source"]) {
    if (user?.role === "admin") { notify("Tidak dapat memesan"); return; }
    if (!items.length || items.some((item) => !Number.isSafeInteger(item.quantity) || item.quantity < 1 || !Number.isSafeInteger(lineAmount(item)) || lineAmount(item) <= 0)) return;
    setDraft({ id: crypto.randomUUID(), items, source });
    setCartOpen(false);
    navigate(user ? "/checkout" : "/login?kembali=checkout");
  }
  const isProduct = location.pathname.startsWith("/produk");
  const openOrder = (id: ProductId, mode: OrderMode) => {
    if (user?.role === "admin") { notify("Tidak dapat memesan"); return; }
    if (mode === "cart" && syncingCart) { setCartOpen(true); return; }
    if (mode === "buy" && !user) { navigate(`/login?pesan=${id}`); return; }
    setSelected({ id, mode });
  };
  useEffect(() => {
    if (!user || user.role === "admin" || !location.pathname.startsWith("/produk")) return;
    const item = products.find((product) => product.id === new URLSearchParams(location.search).get("pesan"));
    if (item) {
      setSelected({ id: item.id, mode: "buy" });
      navigate(location.pathname, { replace: true });
    }
  }, [user, location.pathname, location.search, navigate]);
  const context: Context = {
    openOrder,
    openCart: () => setCartOpen(true),
    draft,
    setDraft,
    removePaid: (ids) => {
      if (!userId || !ids.length) return;
      // The verified server order performs deletion; refresh without writing it back.
      setAccountCart((current) => current?.owner === userId ? { ...current, items: current.items.filter((item) => !ids.includes(item.id)) } : current);
      setGuestCart((current) => current.filter((item) => !ids.includes(item.id)));
    },
    user, setUser, promo,
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-white text-black">
      <header className="sticky top-0 z-40 border-b border-black/10 bg-[#FFB3DE]">
        <div className="mx-auto flex h-[76px] max-w-[1180px] items-center justify-between px-5 lg:px-8">
          <Brand />
          <nav className="hidden h-full items-center gap-9 text-[13px] font-bold text-[#5E5A5A] md:flex">
            <NavLink to="/" end className={({ isActive }) => `nav-main ${isActive ? "nav-main-active" : ""}`}>Home</NavLink>
            <NavLink to="/tentang" className={({ isActive }) => `nav-main ${isActive ? "nav-main-active" : ""}`}>About</NavLink>
            <div className="group relative flex h-full items-center">
              <Link to="/produk" className={`nav-main flex items-center gap-1 ${isProduct ? "nav-main-active" : ""}`}>Product <Icon name="chevron" size={13} className="rotate-90" /></Link>
              <div className="invisible absolute right-0 top-[66px] w-52 translate-y-2 overflow-hidden rounded-xl border border-black/10 bg-white py-2 opacity-0 shadow-lg transition duration-150 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100">
                <ProductLinks />
              </div>
            </div>
            <NavLink to="/faq" className={({ isActive }) => `nav-main ${isActive ? "nav-main-active" : ""}`}>FAQ</NavLink>
            <div className="flex items-center gap-1">
              <button onClick={() => setCartOpen(true)} className="relative grid h-11 w-11 place-items-center text-[#5E5A5A]" aria-label="Buka keranjang">
                <Icon name="cart" size={22} />
                {cart.length > 0 && <span className="absolute right-0 top-2 grid h-5 min-w-5 place-items-center rounded-full bg-black px-1 text-[10px] font-extrabold text-white">{cart.reduce((sum, item) => sum + item.quantity, 0)}</span>}
              </button>
              <AccountLink user={user} />
            </div>
          </nav>
          <div className="flex items-center gap-1 md:hidden">
            <button onClick={() => setCartOpen(true)} className="relative grid h-11 w-11 place-items-center text-[#5E5A5A]" aria-label="Buka keranjang"><Icon name="cart" />{cart.length > 0 && <span className="absolute right-0 top-1 h-5 min-w-5 rounded-full bg-black px-1 text-[10px] font-bold leading-5 text-white">{cart.length}</span>}</button>
            <AccountLink user={user} onClick={() => setMenuOpen(false)} />
            <button onClick={() => setMenuOpen(!menuOpen)} className="grid h-11 w-11 place-items-center text-[#5E5A5A]" aria-label="Buka menu"><Icon name={menuOpen ? "close" : "menu"} size={24} /></button>
          </div>
        </div>
        {menuOpen && (
          <nav className="rounded-b-2xl border-t border-black/10 bg-[#FFB3DE] px-5 pb-5 pt-3 shadow-lg md:hidden">
            <div className="mx-auto grid max-w-[1180px] text-sm font-bold text-[#5E5A5A]">
              <NavLink to="/" end className={({ isActive }) => `mobile-link ${isActive ? "mobile-link-active" : ""}`}>Home</NavLink>
              <NavLink to="/tentang" className={({ isActive }) => `mobile-link ${isActive ? "mobile-link-active" : ""}`}>About</NavLink>
              <button onClick={() => setProductOpen(!productOpen)} className={`mobile-link flex items-center justify-between ${isProduct ? "mobile-link-active" : ""}`}>Product <Icon name="chevron" size={15} className={`transition ${productOpen ? "-rotate-90" : "rotate-90"}`} /></button>
              {productOpen && <div className="ml-4 overflow-hidden rounded-xl border-l border-black/15 bg-white/25 py-1"><ProductLinks mobile /></div>}
              <NavLink to="/faq" className={({ isActive }) => `mobile-link ${isActive ? "mobile-link-active" : ""}`}>FAQ</NavLink>
            </div>
          </nav>
        )}
      </header>
      <main className="page-enter min-h-[calc(100vh-76px)]"><Outlet context={context} /></main>
      {!location.pathname.startsWith("/checkout") && <Footer />}
      <a href={`https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent("Halo NEXORA! Saya membutuhkan bantuan terkait pesanan.")}`} target="_blank" rel="noreferrer" className="fixed bottom-5 right-5 z-30 grid h-14 w-14 place-items-center rounded-full bg-[#4EFF6B] text-black shadow-lg transition hover:-translate-y-1" aria-label="Hubungi NEXORA melalui WhatsApp"><Icon name="whatsapp" size={26} /></a>
      {selected && <OrderModal productId={selected.id} mode={selected.mode} edit={selected.edit} onClose={() => { setSelected(null); if (selected.edit) setCartOpen(true); }} onComplete={completeOrder} />}
      {cartOpen && <CartDrawer cart={cart} setCart={setCart} excluded={excluded} setExcluded={setExcluded} promo={promo} syncing={syncingCart} problem={cartProblem} retry={() => { if (syncingCart) setCartAttempt((value) => value + 1); else { setCartProblem(""); setAccountCart((value) => value ? { ...value } : value); } }} onClose={() => setCartOpen(false)} onCheckout={(items) => startCheckout(items, "cart")} onEdit={(item) => { setCartOpen(false); setSelected({ id: item.productId, mode: "cart", edit: item }); }} />}
      {toast && <div className="fixed bottom-24 left-1/2 z-[80] flex -translate-x-1/2 items-center gap-2 rounded-full bg-black px-5 py-3 text-sm font-bold text-white shadow-xl"><Icon name="check" size={15} className="text-[#4EFF6B]" />{toast}</div>}
    </div>
  );
}

function ProductLinks({ mobile = false }: { mobile?: boolean }) {
  return <>{([["all", "All"], ["app", "App Premium"], ["design", "Jasa Desain"], ["video", "Jasa Edit Video"]] as [Category, string][]).map(([slug, label]) => <Link key={slug} to={`/produk/${slug}`} className={mobile ? "block px-4 py-3 text-sm" : "block px-5 py-3 text-xs font-bold text-[#5E5A5A] hover:bg-[#FFB3DE]/30 hover:text-black"}>{label}</Link>)}</>;
}

export function HomePage() {
  return (
    <>
      <section className="relative isolate border-b border-black/10 bg-[#302523]">
        <div className="pointer-events-none relative z-10 mx-auto flex min-h-[650px] max-w-[1180px] items-end px-5 pb-24 pt-48 text-white md:min-h-[610px] md:items-center md:pt-20 lg:px-8">
          <div className="min-w-0">
            <p className="mb-4 text-sm font-bold">Aplikasi premium & layanan kreatif</p>
            <h1 className="max-w-2xl text-[clamp(2.7rem,6vw,5.2rem)] font-extrabold leading-[1.02] tracking-[-.055em]">Kebutuhan digital, lebih mudah bersama NEXORA.</h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-white">Temukan aplikasi premium, jasa desain grafis, dan editing video dengan proses pemesanan yang jelas dan praktis.</p>
            <div className="mt-8 flex flex-wrap gap-3"><Link to="/produk" className="btn-primary pointer-events-auto min-h-11 !text-sm text-black focus-visible:!outline-white">Lihat Produk <Icon name="arrow" size={17} /></Link><Link to="/tentang" className="btn-secondary pointer-events-auto min-h-11 !text-sm text-black focus-visible:!outline-white">Tentang NEXORA</Link></div>
          </div>
        </div>
        <HeroCarousel />
      </section>
      <section className="mx-auto max-w-[1180px] px-5 py-16 lg:px-8">
        <div className="flex items-end justify-between gap-6"><div><p className="section-kicker">Pilihan NEXORA</p><h2 className="section-title">Layanan untuk kebutuhan digital Anda</h2></div><Link to="/produk" className="hidden text-sm font-bold underline underline-offset-8 sm:block">Lihat semua produk</Link></div>
        <div className="mt-9 grid gap-px overflow-hidden rounded-2xl border border-black/10 bg-black/10 md:grid-cols-3">
          {[["Aplikasi Premium", "Akses aplikasi pilihan dengan durasi yang fleksibel.", "/produk/app"], ["Jasa Desain", "Visual yang disesuaikan dengan konsep dan kebutuhan Anda.", "/produk/design"], ["Jasa Edit Video", "Video yang rapi dan siap digunakan untuk berbagai tujuan.", "/produk/video"]].map(([title, copy, path]) => <Link key={title} to={path} className="group bg-white p-7 transition hover:bg-[#FFB3DE]/20"><span className="text-xs font-bold text-[#5E5A5A]">NEXORA</span><h3 className="mt-8 text-xl font-extrabold">{title}</h3><p className="mt-2 text-sm leading-6 text-[#5E5A5A]">{copy}</p><span className="mt-6 inline-flex items-center gap-2 text-xs font-bold">Lihat pilihan <Icon name="arrow" size={15} className="transition group-hover:translate-x-1" /></span></Link>)}
        </div>
      </section>
    </>
  );
}

export function AboutPage() {
  return (
    <section className="mx-auto max-w-[1080px] px-5 py-14 md:py-20 lg:px-8">
      <div className="grid gap-12 border-b border-black/10 pb-14 md:grid-cols-[.7fr_1.3fr]">
        <div><p className="section-kicker">Tentang kami</p><h1 className="page-title">Tentang NEXORA</h1></div>
        <div className="space-y-5 text-base leading-8 text-[#5E5A5A]"><p>NEXORA merupakan platform penyedia kebutuhan digital yang menghadirkan berbagai pilihan aplikasi premium dan layanan kreatif dalam satu tempat.</p><p>Kami menyediakan akses aplikasi premium untuk mendukung produktivitas serta layanan desain grafis dan editing video untuk membantu kebutuhan visual dan konten digital.</p><p>Melalui NEXORA, kami ingin memberikan pengalaman pemesanan layanan digital yang praktis, mudah diakses, dan transparan bagi setiap pelanggan.</p></div>
      </div>
      <div className="grid gap-12 py-14 md:grid-cols-2">
        <div><p className="section-kicker">Visi</p><h2 className="mt-4 text-2xl font-extrabold leading-tight">Menjadi platform layanan digital yang praktis dan terpercaya.</h2><p className="mt-4 leading-7 text-[#5E5A5A]">Memenuhi kebutuhan teknologi serta kreativitas digital dengan proses yang mudah dipahami.</p></div>
        <div><p className="section-kicker">Misi</p><ol className="mt-5 space-y-5">{["Menyediakan berbagai pilihan aplikasi premium sesuai kebutuhan pelanggan.", "Menghadirkan layanan desain grafis dan editing video yang kreatif dan berkualitas.", "Memberikan proses pemesanan yang mudah, transparan, dan efisien.", "Mengutamakan pengalaman dan kepuasan pelanggan."].map((item, index) => <li key={item} className="flex gap-4 border-b border-black/10 pb-5 text-sm leading-6 text-[#5E5A5A]"><span className="font-extrabold text-black">0{index + 1}</span>{item}</li>)}</ol></div>
      </div>
    </section>
  );
}

export function ProductPage() {
  const { category = "all" } = useParams();
  const active = (["all", "app", "design", "video"].includes(category) ? category : "all") as Category;
  const [search, setSearch] = useState("");
  const { openOrder } = useOutletContext<Context>();
  const filtered = products.filter((item) => (active === "all" || item.category === active) && `${item.name} ${item.description}`.toLowerCase().includes(search.toLowerCase()));
  return (
    <section className="mx-auto max-w-[1180px] px-5 py-12 md:py-16 lg:px-8">
      <div className="flex flex-col justify-between gap-7 border-b border-black/10 pb-9 md:flex-row md:items-end">
        <div><p className="section-kicker">Katalog</p><h1 className="page-title">Produk & layanan</h1></div>
        <label className="relative block w-full md:w-80"><Icon name="search" className="absolute left-4 top-1/2 -translate-y-1/2 text-[#5E5A5A]" /><input value={search} onChange={(e) => setSearch(e.target.value)} className="field !pl-12" placeholder="Cari produk atau layanan" /></label>
      </div>
      <div className="mt-7 flex gap-2 overflow-x-auto pb-2">{([["all", "All"], ["app", "App Premium"], ["design", "Jasa Desain"], ["video", "Jasa Edit Video"]] as [Category, string][]).map(([slug, label]) => <Link key={slug} to={`/produk/${slug}`} className={`category-tab ${active === slug ? "category-tab-active" : ""}`}>{label}</Link>)}</div>
      <div className="mt-9 grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((product) => <article key={product.id} className="product-card">
          <div className="relative aspect-square overflow-hidden rounded-xl bg-[#f7f7f7]"><img src={product.image} alt={product.name} className={`h-full w-full ${product.id === "video" ? "object-cover" : "object-contain"}`} /></div>
          <div className="pt-5"><h2 className="text-lg font-extrabold">{product.name}</h2><p className="mt-2 min-h-12 text-sm leading-6 text-[#5E5A5A]">{product.description}</p><p className="mt-4 text-xs font-bold text-[#5E5A5A]">Mulai dari</p><p className="mt-1 text-xl font-extrabold">{rupiah(product.price)}</p>
            <div className="mt-5 grid gap-2"><button onClick={() => openOrder(product.id, "cart")} className="btn-secondary w-full">Masukkan Keranjang</button><button onClick={() => openOrder(product.id, "buy")} className="btn-primary w-full">Pesan Sekarang</button></div>
          </div>
        </article>)}
      </div>
      {!filtered.length && <p className="py-16 text-center text-sm font-bold text-[#5E5A5A]">Produk tidak ditemukan.</p>}
    </section>
  );
}

export function FaqPage() {
  const faqs = [
    ["Apa itu NEXORA?", "NEXORA adalah platform kebutuhan digital yang menyediakan aplikasi premium, jasa desain grafis, dan jasa edit video."],
    ["Produk dan layanan apa saja yang tersedia?", "Tersedia Canva Premium, Netflix Premium, Zoom Pro, jasa desain grafis, serta jasa edit video."],
    ["Bagaimana cara melakukan pemesanan?", "Buka halaman Product, pilih produk, sesuaikan paket, lalu masukkan ke keranjang atau gunakan tombol Pesan Sekarang."],
    ["Bagaimana cara melakukan pembayaran?", "Aplikasi premium dibayar lunas di awal. Layanan kreatif menggunakan DP 50% sesuai konfigurasi saat ini."],
    ["Apakah pembayaran dapat dilakukan menggunakan QRIS?", "Ya. Seluruh pembayaran awal dilakukan melalui QRIS resmi NEXORA yang tampil pada halaman checkout."],
    ["Bagaimana cara mengirimkan bukti pembayaran?", "Setelah membayar, tekan tombol Kirim Bukti Pembayaran dan lampirkan tangkapan layar transaksi melalui WhatsApp."],
    ["Bagaimana cara mengetahui status pesanan?", "Admin memverifikasi pembayaran secara manual. Perkembangan pesanan dan pembayaran dapat dilihat di riwayat pada halaman akun."],
    ["Bagaimana cara menghubungi admin?", "Tekan ikon WhatsApp di kanan bawah halaman untuk terhubung ke nomor admin NEXORA."],
  ];
  return <section className="mx-auto max-w-[880px] px-5 py-14 md:py-20 lg:px-8"><div className="border-b border-black/10 pb-9"><p className="section-kicker">Bantuan</p><h1 className="page-title">Pertanyaan umum</h1><p className="mt-3 text-sm text-[#5E5A5A]">Informasi singkat mengenai produk, pemesanan, dan pembayaran di NEXORA.</p></div><div className="divide-y divide-black/10">{faqs.map(([question, answer]) => <details key={question} className="group py-6"><summary className="flex cursor-pointer list-none items-center justify-between gap-5 font-bold">{question}<Icon name="plus" size={19} className="shrink-0 transition group-open:rotate-45" /></summary><p className="max-w-2xl pt-4 text-sm leading-7 text-[#5E5A5A]">{answer}</p></details>)}</div></section>;
}

export function CheckoutPage() {
  const { draft, openCart, user } = useOutletContext<Context>();
  if (user?.role === "admin") return <section className="mx-auto grid min-h-[65vh] max-w-xl place-items-center px-5 text-center"><div><h1 className="text-3xl font-extrabold">Tidak dapat memesan</h1><p className="mt-3 text-sm text-[#5E5A5A]">Akun admin tidak dapat membuat pesanan.</p><Link to="/produk" className="btn-primary mt-6 inline-flex min-h-11 items-center">Kembali ke toko</Link></div></section>;
  return draft?.items.length ? user ? <CheckoutDetails key={draft.id} draft={draft} /> :
    <section className="mx-auto max-w-xl px-5 py-16 text-center"><Link className="btn-primary min-h-11" to="/login?kembali=checkout">Masuk untuk melanjutkan checkout</Link></section> :
    <section className="mx-auto grid min-h-[65vh] max-w-xl place-items-center px-5 text-center"><div><h1 className="text-3xl font-extrabold">Belum ada pesanan</h1><p className="mt-3 text-sm text-[#5E5A5A]">Pilih produk terlebih dahulu atau lanjutkan checkout dari keranjang.</p><div className="mt-6 flex flex-wrap justify-center gap-3"><Link to="/produk" className="btn-primary">Lihat Produk</Link><button onClick={openCart} className="btn-secondary">Buka Keranjang</button></div></div></section>;
}

function PurchaseSummary({ totals, hasDp }: { totals: Totals; hasDp: boolean }) {
  const row = (label: string, value: number, strong = false, negative = false) =>
    <div className={`flex justify-between gap-3 ${strong ? "font-extrabold text-black" : "text-[#5E5A5A]"}`}><span>{label}</span><span className="shrink-0">{negative && value ? "−" : ""}{rupiah(value)}</span></div>;
  return <div className="space-y-2 text-sm">
    <p className="text-xs text-[#5E5A5A]">Estimasi sementara; nilai final dihitung oleh server.</p>
    {row("Harga awal", totals.subtotal)}
    {row(`Diskon${totals.percent ? ` (${totals.percent}%)` : ""}`, totals.discount, false, true)}
    {row("Total pesanan", totals.total, true)}
    {hasDp && <div className="space-y-2 border-t border-black/10 pt-2">{row(`DP ${DP}%`, totals.dp)}{row("Sisa pembayaran", totals.remaining)}<p className="text-[#5E5A5A]">Sisa pembayaran tidak ditagihkan pada transaksi awal.</p></div>}
    <div className="border-t border-black/10 pt-2">{row("Dibayar sekarang", totals.due, true)}</div>
  </div>;
}

function CheckoutDetails({ draft }: { draft: Draft }) {
  const { setDraft, user, promo, removePaid } = useOutletContext<Context>();
  const navigate = useNavigate();
  const checkoutItems = draft.items;
  const hideShippingAddress = checkoutItems.some((item) => item.productId === "design" || item.productId === "video");
  const data = useDemoData();
  const profile = data.customers.find((item) => item.id === user?.id);
  const [customer, setCustomer] = useState(() => ({ name: user?.name ?? "", whatsapp: profile?.whatsapp ?? user?.whatsapp ?? "", address: profile?.address ?? user?.address ?? "" }));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const order = draft.order;
  const totals = order?.totals ?? summarize(checkoutItems, promo);
  const status = order?.status ?? "pending";
  const hasDp = checkoutItems.some((item) => item.paymentType === "DP");
  const proofAmount = order?.demo?.proofAmount ?? (order
    ? order.status === "paid" ? order.totals.remaining : order.totals.due
    : 0);
  const awaitingVerification = order?.status === "verification";
  const orders = data.orders;
  const orderId = order?.id;
  useEffect(() => {
    if (!orderId || !user) return;
    let active = true;
    api.order(orderId).then((next) => {
      if (active) setDraft((current) => current?.id === draft.id ? { ...current, order: next } : current);
    }).catch(() => {});
    return () => { active = false; };
  }, [orderId, orders, user?.id, draft.id, setDraft]);
  function applyOrder(next: CheckoutOrder) {
    setDraft((current) => current?.id === draft.id ? { ...current, order: next, customer } : current);
    if (draft.source === "cart" && ["paid", "processing", "shipped", "completed"].includes(next.status)) {
      removePaid(next.paidCartItemIds.filter((id) => checkoutItems.some((item) => item.id === id)));
    }
  }
  async function handleOrder() {
    if (busy) return;
    setError("");
    if (!order && !validPhone(customer.whatsapp)) {
      setError("Masukkan nomor WhatsApp yang valid sebelum membuat pesanan."); return;
    }
    setBusy(true);
    try {
      const next = order ? await api.order(order.id) : await api.createOrder(checkoutItems, { name: customer.name, whatsapp: customer.whatsapp.trim(), address: hideShippingAddress ? "" : customer.address.trim() }, draft.id, draft.source);
      applyOrder(next);
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }
  async function submitProof(simulated: boolean) {
    if (!order || busy) return;
    setBusy(true); setError("");
    try { applyOrder(await api.demoProof(order.id, simulated)); }
    catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }
  return <section className="bg-[#f7f7f7] px-5 pb-28 pt-10 md:pt-14"><div className="mx-auto max-w-[1080px]">
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4"><div><p className="section-kicker">Pembayaran</p><h1 className="page-title">Checkout QRIS</h1></div><button onClick={() => { setDraft(null); navigate("/produk"); }} className="min-h-11 text-sm font-bold underline underline-offset-4">{order ? "Kembali ke produk" : "Batalkan"}</button></div>
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <div className="space-y-5 rounded-2xl border border-black/10 bg-white p-5 md:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/10 pb-4"><h2 className="text-lg font-extrabold">Ringkasan pesanan</h2><span className="rounded-full bg-[#FFB3DE] px-3 py-2 text-xs font-bold">{statusLabels[status]}</span></div>
        <div className="space-y-3">{checkoutItems.map((item) => <div key={item.id} className="flex justify-between gap-3 text-sm"><span>{item.name} · {item.package} × {item.quantity}</span><b className="shrink-0">{rupiah(lineAmount(item))}</b></div>)}</div>
        <PurchaseSummary totals={totals} hasDp={hasDp} />
        {!order && <div className="grid gap-4 border-t border-black/10 pt-4 sm:grid-cols-2">
          <p className="text-sm"><b>Nama pelanggan</b><span className="mt-2 block">{user?.name}</span></p>
          <label className="grid gap-2 text-sm font-bold">Nomor WhatsApp<input className="field min-h-11" type="tel" autoComplete="tel" value={customer.whatsapp} onChange={(e) => setCustomer({ ...customer, whatsapp: e.target.value })} /></label>
          {!hideShippingAddress && <label className="grid gap-2 text-sm font-bold sm:col-span-2">Alamat pengiriman (opsional)<textarea className="field min-h-11" autoComplete="street-address" value={customer.address} onChange={(e) => setCustomer({ ...customer, address: e.target.value })} /></label>}
        </div>}
        {order && <div className="break-words text-sm"><p><b>ID Pesanan:</b> {order.id}</p>{order.demo && <p className="mt-2"><b>{order.demo.paymentLabel}</b> · Sisa tagihan {rupiah(order.demo.outstanding)}</p>}<Link className="mt-2 inline-flex min-h-11 items-center font-bold underline" to="/login">Lihat riwayat pesanan</Link></div>}
        {(user || order) && <button type="button" disabled={busy} onClick={handleOrder} className="btn-secondary min-h-11 w-full disabled:opacity-60">{busy ? "Memproses…" : order ? "Perbarui status pembayaran" : "Konfirmasi pesanan"}</button>}
        {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
      </div>
      <div className="space-y-5">
        <div className="rounded-2xl border border-black/10 bg-white p-5 md:p-7">
          <h2 className="text-lg font-extrabold">Pembayaran QRIS</h2>
          <p className="mt-2 text-sm leading-6 text-[#5E5A5A]">{useMockData ? "Mode simulasi. Jangan transfer uang atau kirim data pribadi untuk uji coba." : "Pesanan dan catatan bukti tersimpan melalui API. QRIS pada halaman ini masih contoh; jangan transfer uang."}</p>
          {!order && <p className="mt-3 text-sm">Konfirmasi pesanan untuk mendapatkan ID yang digunakan saat mencocokkan bukti.</p>}
          {order && proofAmount > 0 && <><p className="mt-3 text-xl font-extrabold">{rupiah(proofAmount)}</p><p className="mt-2 text-sm leading-6">WhatsApp membuka pesan berisi ID pesanan. Lampirkan bukti di chat, lalu kembali untuk mencatat pengiriman. Aplikasi tidak menerima lampiran secara otomatis.</p>
            <details className="mt-2 text-sm"><summary className="flex min-h-11 cursor-pointer items-center font-bold underline">Lihat QRIS NEXORA</summary><p className="mb-2">Referensi tampilan saja. Jangan dipindai untuk uji coba.</p><img src="/assets/qris.jpeg" alt="Gambar QRIS NEXORA" className="mx-auto h-auto w-full max-w-[340px] object-contain" onError={(event) => { event.currentTarget.replaceWith(document.createTextNode("Gambar QRIS tidak tersedia.")); }} /></details>
            <a href={demoProofLink(order.id, proofAmount)} target="_blank" rel="noreferrer" className="btn-primary mt-4 min-h-11 w-full"><Icon name="whatsapp" /> Buka WhatsApp</a>
            <div className="mt-3 flex flex-wrap gap-2"><button disabled={busy || awaitingVerification} className="btn-secondary min-h-11" onClick={() => submitProof(false)}>{awaitingVerification ? "Menunggu verifikasi" : "Saya sudah mengirim bukti"}</button>{useMockData && <button disabled={busy} className="btn-secondary min-h-11" onClick={() => submitProof(true)}>Kirim bukti contoh</button>}</div>
          </>}
          {order && !proofAmount && <p className="mt-3 text-sm">{order.demo?.paymentLabel ?? statusLabels[status]}</p>}
        </div>
        <div className="rounded-2xl border border-black/10 bg-white p-5"><h2 className="font-extrabold">Status pesanan</h2><ol className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">{Object.entries(statusLabels).filter(([key]) => !["cancelled", "rejected"].includes(key) || status === key).map(([key, label], index) => <li key={key} aria-current={status === key ? "step" : undefined} className={`flex items-center gap-2 text-sm ${status === key ? "font-extrabold" : "text-[#5E5A5A]"}`}><span className="grid size-7 shrink-0 place-items-center rounded-full bg-black/5 text-xs">{index + 1}</span>{label}</li>)}</ol></div>
      </div>
    </div>
  </div></section>;
}

const validPhone = (value: string) => /^\+?\d{8,15}$/.test(value.replace(/[\s()-]/g, ""));

function Footer() {
  return <footer className="border-t border-black/10 bg-black text-white"><div className="mx-auto grid max-w-[1180px] gap-9 px-5 py-11 md:grid-cols-[1.4fr_1fr_1fr] lg:px-8"><div><p className="text-xl font-extrabold text-[#4EFF6B]">NEXORA</p><p className="mt-3 max-w-xs text-sm leading-6 text-white/55">Kebutuhan digital Anda, solusi kreatif kami.</p></div><div><p className="text-sm font-bold">Navigasi</p><div className="mt-4 grid gap-3 text-xs text-white/55"><Link to="/">Home</Link><Link to="/tentang">About</Link><Link to="/produk">Product</Link><Link to="/faq">FAQ</Link></div></div><div><p className="text-sm font-bold">Bantuan</p><div className="mt-4 grid gap-3 text-xs text-white/55"><a href={`https://wa.me/${CONFIG.whatsapp}`}>WhatsApp</a><Link to="/faq">Informasi pembayaran</Link><Link to="/faq">Kebijakan revisi</Link></div></div></div><div className="border-t border-white/10 px-5 py-5 text-center text-[11px] text-white/40">© 2026 NEXORA. Seluruh hak dilindungi.</div></footer>;
}

function OrderModal({ productId, mode, edit, onClose, onComplete }: { productId: ProductId; mode: OrderMode; edit?: CartItem; onClose: () => void; onComplete: (item: CartItem, mode: OrderMode) => void }) {
  const product = products.find((item) => item.id === productId)!;
  const [accountType, setAccountType] = useState(edit?.options?.accountType ?? "1P1U");
  const options = productId === "canva" ? appPrices.canva : productId === "zoom" ? appPrices.zoom : productId === "netflix" ? (accountType === "1P1U" ? appPrices.netflix1p1u : appPrices.netflix1p2u) : [];
  const [duration, setDuration] = useState(edit?.options?.duration ?? 0);
  const [quantity, setQuantity] = useState(edit?.quantity ?? 1);
  const [designer, setDesigner] = useState(edit?.options?.designer ?? false);
  const [serviceIndex, setServiceIndex] = useState(edit?.options?.serviceIndex ?? 0);
  const [slides, setSlides] = useState(edit?.options?.slides ?? 1);
  const [designCount, setDesignCount] = useState(edit?.options?.designCount ?? 1);
  const [names, setNames] = useState(edit?.options?.names ?? 0);
  const [rush, setRush] = useState(edit?.rush ?? false);
  const [form, setForm] = useState({ brief: productId === "design" ? edit?.details ?? "" : "", purpose: productId === "video" ? edit?.details ?? "" : "", style: "", reference: "", notes: "" });
  const isApp = product.category === "app";
  const service = productId === "design" ? designPrices[serviceIndex] : videoPrices[serviceIndex];
  const packagePrice = useMemo(() => {
    if (isApp) return (options[duration]?.[1] || 0) + (productId === "canva" && designer ? 2000 : 0);
    if (productId === "video") return videoPrices[serviceIndex][1];
    let total = designPrices[serviceIndex][1];
    if (designPrices[serviceIndex][0].includes("Carousel")) total *= slides;
    if (designPrices[serviceIndex][0].includes("Sertifikat")) { total *= designCount; if (names > 0) total += names > 20 ? names * 4000 : 7000; }
    return total;
  }, [isApp, options, duration, productId, designer, serviceIndex, slides, designCount, names]);
  const total = Math.round(packagePrice * quantity * (!isApp && rush ? 1.1 : 1));
  const due = isApp ? total : Math.round(total * DP / 100);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const packageName = isApp ? `${productId === "netflix" ? `${accountType} · ` : ""}${options[duration][0]}${designer ? " · Akun Designer" : ""}` : `${service[0]}${productId === "design" && service[0].includes("Carousel") ? ` · ${slides} slide` : ""}`;
    onComplete({ id: edit?.id ?? crypto.randomUUID(), productId, name: product.name, package: packageName, price: packagePrice, quantity, rush, paymentType: isApp ? "LUNAS" : "DP", details: [form.brief, form.purpose, form.style, form.reference, form.notes].filter(Boolean).join(" · "), options: { accountType, duration, designer, serviceIndex, slides, designCount, names } }, mode);
  };
  return <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/55 md:items-center md:p-5" role="dialog" aria-modal="true"><div className="modal-in relative max-h-[94vh] w-full max-w-5xl overflow-hidden overflow-y-auto rounded-t-2xl bg-white md:rounded-2xl"><button onClick={onClose} className="absolute right-4 top-4 z-10 grid h-10 w-10 place-items-center rounded-full bg-white shadow-md" aria-label="Tutup"><Icon name="close" /></button><form onSubmit={submit} className="grid lg:grid-cols-[.75fr_1.25fr]">
    <aside className="bg-[#f5f5f5] p-5 md:p-8"><img src={product.image} alt={product.name} className={`aspect-square w-full rounded-xl ${productId === "video" ? "object-cover" : "object-contain"}`} /><h2 className="mt-5 text-2xl font-extrabold">{product.name}</h2><p className="mt-3 text-sm leading-6 text-[#5E5A5A]">{product.description}</p><div className="mt-5 rounded-xl border border-black/10 bg-white p-4 text-sm leading-6"><b>{isApp ? "PEMBAYARAN LUNAS" : `DP ${DP}%`}</b><p className="mt-1 text-[#5E5A5A]">{isApp ? "Pesanan diproses setelah pembayaran penuh." : "Sisa pembayaran tidak ditagihkan pada transaksi awal."}</p></div></aside>
    <div className="p-5 md:p-8"><p className="section-kicker">{mode === "cart" ? "Masukkan keranjang" : "Pesan sekarang"}</p>
    {isApp ? <div className="mt-5 space-y-4">{productId === "netflix" && <div><p className="field-label mb-2">Jenis akun</p><div className="grid grid-cols-2 gap-2">{["1P1U", "1P2U"].map((type) => <button type="button" key={type} onClick={() => { setAccountType(type); setDuration(0); }} className={`choice ${accountType === type ? "choice-active" : ""}`}>{type}</button>)}</div></div>}<label className="field-label block">Durasi<select className="field mt-2" value={duration} onChange={(e) => setDuration(Number(e.target.value))}>{options.map(([label, price], index) => <option key={label} value={index}>{label} — {rupiah(price)}</option>)}</select></label>{productId === "canva" && <label className="flex items-center justify-between rounded-xl border border-black/10 p-4"><span><b className="text-sm">Akun Designer</b><small className="mt-1 block text-[#5E5A5A]">Tambahan Rp2.000</small></span><input type="checkbox" checked={designer} onChange={(e) => setDesigner(e.target.checked)} className="h-5 w-5 accent-[#4EFF6B]" /></label>}<div><p className="field-label mb-2">Kuantitas</p><Quantity value={quantity} setValue={setQuantity} /></div></div>
    : <div className="mt-5 space-y-4"><label className="field-label block">{productId === "design" ? "Jenis desain" : "Durasi video"}<select className="field mt-2" value={serviceIndex} onChange={(e) => setServiceIndex(Number(e.target.value))}>{(productId === "design" ? designPrices : videoPrices).map(([label, price], index) => <option key={label} value={index}>{label} — {rupiah(price)}{label.includes("Carousel") ? " / slide" : ""}</option>)}</select></label>
    {productId === "design" && service[0].includes("Carousel") && <label className="field-label block">Jumlah slide<input type="number" min="1" className="field mt-2" value={slides} onChange={(e) => setSlides(Math.max(1, Number(e.target.value)))} /></label>}
    {productId === "design" && service[0].includes("Sertifikat") && <div className="grid grid-cols-2 gap-4"><label className="field-label">Jumlah desain<input type="number" min="1" className="field mt-2" value={designCount} onChange={(e) => setDesignCount(Math.max(1, Number(e.target.value)))} /></label><label className="field-label">Jumlah nama<input type="number" min="0" className="field mt-2" value={names} onChange={(e) => setNames(Math.max(0, Number(e.target.value)))} /><small className="mt-1 block text-[#5E5A5A]">Rp7.000; lebih dari 20 nama Rp4.000/nama</small></label></div>}
    {productId === "design" ? <><label className="field-label block">Konsep / brief<textarea className="field mt-2 min-h-24" value={form.brief} onChange={(e) => setForm({ ...form, brief: e.target.value })} placeholder="Jelaskan konsep, ukuran, warna, dan isi desain" /></label><label className="field-label block">Unggah referensi<input type="file" className="field mt-2 text-xs" /></label></> : <div className="grid gap-4 sm:grid-cols-2"><label className="field-label">Tujuan video<input className="field mt-2" value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} placeholder="Konten, tugas, promosi..." /></label><label className="field-label">Gaya editing<input className="field mt-2" value={form.style} onChange={(e) => setForm({ ...form, style: e.target.value })} placeholder="Rapi, dinamis, sinematik..." /></label><label className="field-label">Referensi / tautan<input className="field mt-2" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} placeholder="https://..." /></label><label className="field-label">Tautan footage<input className="field mt-2" placeholder="Tautan Google Drive" /></label></div>}<label className="field-label block">Catatan tambahan<textarea className="field mt-2 min-h-20" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></label><label className="flex items-center justify-between rounded-xl border border-[#FFB3DE] bg-[#FFB3DE]/20 p-4"><span><b className="text-sm">Pesanan Kilat +10%</b><small className="mt-1 block text-[#5E5A5A]">Opsional untuk pesanan mendesak</small></span><input type="checkbox" checked={rush} onChange={(e) => setRush(e.target.checked)} className="h-5 w-5 accent-[#4EFF6B]" /></label></div>}
    <div className="mt-6 rounded-xl border border-black/10 bg-white p-5"><div className="flex justify-between text-sm text-[#5E5A5A]"><span>Total pesanan</span><span>{rupiah(total)}</span></div>{!isApp && <div className="mt-2 flex justify-between text-sm text-[#5E5A5A]"><span>Sisa pembayaran</span><span>{rupiah(total - due)}</span></div>}<div className="mt-4 flex justify-between gap-3 border-t border-black/10 pt-4 font-bold"><span>{isApp ? "Bayar penuh" : `DP ${DP}%`}</span><span className="text-xl">{rupiah(due)}</span></div></div><button type="submit" className="btn-primary mt-5 w-full !py-4">{edit ? "Simpan perubahan" : mode === "cart" ? "Masukkan Keranjang" : "Lanjut ke Pembayaran"} <Icon name={mode === "cart" ? "cart" : "arrow"} size={17} /></button></div>
  </form></div></div>;
}

function Quantity({ value, setValue }: { value: number; setValue: (value: number) => void }) {
  return <div className="inline-flex items-center rounded-xl border border-black/15"><button type="button" aria-label="Kurangi kuantitas" onClick={() => setValue(Math.max(1, value - 1))} className="grid size-11 place-items-center rounded-l-xl"><Icon name="minus" size={15} /></button><span className="w-8 text-center text-sm font-bold">{value}</span><button type="button" aria-label="Tambah kuantitas" onClick={() => setValue(value + 1)} className="grid size-11 place-items-center rounded-r-xl bg-[#4EFF6B]"><Icon name="plus" size={15} /></button></div>;
}

function CartDrawer({ cart, setCart, excluded, setExcluded, promo, syncing, problem, retry, onClose, onCheckout, onEdit }: {
  cart: CartItem[]; setCart: (update: (old: CartItem[]) => CartItem[]) => void;
  excluded: string[]; setExcluded: React.Dispatch<React.SetStateAction<string[]>>;
  promo: Promo; syncing: boolean; problem: string; retry: () => void;
  onClose: () => void; onCheckout: (items: CartItem[]) => void; onEdit: (item: CartItem) => void;
}) {
  const chosen = cart.filter((item) => !excluded.includes(item.id));
  const allSelected = !!cart.length && chosen.length === cart.length;
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>("button")?.focus();
    return () => { if (previous?.isConnected) previous.focus(); };
  }, []);
  return <div className="fixed inset-0 z-[70] bg-black/45" onKeyDown={(event) => {
    if (event.key === "Escape") { onClose(); return; }
    if (event.key !== "Tab") return;
    const tabbable = panel.current?.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled), a[href]");
    if (!tabbable?.length) return;
    const first = tabbable[0], last = tabbable[tabbable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }}>
    <button className="absolute inset-0 h-full w-full" tabIndex={-1} onClick={onClose} aria-label="Tutup keranjang" />
    <aside ref={panel} role="dialog" aria-modal="true" aria-labelledby="cart-title" className="drawer-in absolute right-0 top-0 flex h-full w-full max-w-md flex-col overflow-hidden rounded-l-2xl bg-white">
      <div className="flex items-center justify-between border-b border-black/10 p-4 sm:px-5"><div><p className="section-kicker">Keranjang</p><h2 id="cart-title" className="mt-1 text-xl font-extrabold">{cart.length} produk</h2></div><button onClick={onClose} aria-label="Tutup panel keranjang" className="grid size-11 place-items-center rounded-full hover:bg-black/5"><Icon name="close" /></button></div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 sm:px-5">
        {problem && <p role="alert" className="text-sm text-red-800">{problem} <button className="min-h-11 font-bold underline" onClick={retry}>Coba lagi</button></p>}
        {syncing && !problem && <p role="status" className="py-5 text-sm">Memuat keranjang akun…</p>}
        {!syncing && !cart.length && <div className="grid min-h-44 place-items-center text-center"><div><Icon name="cart" size={34} className="mx-auto text-[#5E5A5A]" /><h3 className="mt-4 text-xl font-extrabold">Keranjang masih kosong</h3><button onClick={onClose} className="btn-primary mt-4 min-h-11">Lanjut Belanja</button></div></div>}
        {!!cart.length && <><div className="mb-2 flex flex-wrap items-center justify-between gap-1 text-sm">
          <label className="flex min-h-11 cursor-pointer items-center gap-2 font-bold"><input type="checkbox" checked={allSelected} ref={(node) => { if (node) node.indeterminate = chosen.length > 0 && !allSelected; }} onChange={() => setExcluded(allSelected ? cart.map((item) => item.id) : [])} className="size-5 accent-black" /> Pilih semua</label>
          <span aria-live="polite" className="text-[#5E5A5A]">{chosen.length} dipilih</span>
        </div><div className="space-y-3">{cart.map((item) => {
          const product = products.find((entry) => entry.id === item.productId);
          const checked = !excluded.includes(item.id);
          return <article key={item.id} className={`rounded-xl border p-3 ${checked ? "border-black/45 bg-white" : "border-black/10 bg-[#f7f7f7]"}`}>
            <div className="flex items-start gap-2">
              <label className="grid size-11 shrink-0 cursor-pointer place-items-center"><input type="checkbox" checked={checked} aria-label={`Pilih ${item.name} ${item.package}`} onChange={() => setExcluded((current) => checked ? [...current, item.id] : current.filter((id) => id !== item.id))} className="size-5 accent-black" /></label>
              {product && <img src={product.image} alt="" className="size-12 shrink-0 rounded-lg object-cover" />}
              <div className="min-w-0 flex-1"><b className="text-sm">{item.name}</b><p className="mt-1 text-sm leading-5 text-[#5E5A5A]">{item.package}</p><p className="mt-1 text-xs font-bold">{item.paymentType}</p></div>
              <button onClick={() => setCart((current) => current.filter((entry) => entry.id !== item.id))} className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-black/5" aria-label={`Hapus ${item.name}`}><Icon name="trash" size={16} /></button>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-black/10 pt-3"><Quantity value={item.quantity} setValue={(quantity) => setCart((current) => current.map((entry) => entry.id === item.id ? { ...entry, quantity } : entry))} /><div className="text-right"><b>{rupiah(lineAmount(item))}</b><button onClick={() => onEdit(item)} className="ml-auto block min-h-11 text-sm font-bold underline">Ubah pesanan</button></div></div>
          </article>;
        })}</div></>}
      </div>
      {!!cart.length && <div className="max-h-[45dvh] shrink-0 overflow-y-auto border-t border-black/10 bg-white p-4 sm:px-5">
        <PurchaseSummary totals={summarize(chosen, promo)} hasDp={chosen.some((item) => item.paymentType === "DP")} />
        <button disabled={!chosen.length} onClick={() => onCheckout(chosen)} className="btn-primary mt-3 min-h-11 w-full disabled:cursor-not-allowed disabled:opacity-60">Checkout <Icon name="arrow" size={17} /></button>
      </div>}
    </aside>
  </div>;
}
