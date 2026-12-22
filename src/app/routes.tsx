import { createBrowserRouter, Navigate } from "react-router";
import { AboutPage, CheckoutPage, FaqPage, HomePage, Layout, ProductPage } from "./Nexora";
import { AccountPage } from "./Account";

export const router = createBrowserRouter([
  { path: "/admin/login", element: <Navigate to="/login?next=%2Fadmin%2Fdashboard" replace /> },
  { path: "/admin", element: <Navigate to="/admin/dashboard" replace /> },
  { path: "/admin/:section", lazy: async () => ({ Component: (await import("./admin/Admin")).AdminRoute }) },
  {
    path: "/",
    Component: Layout,
    children: [
      { index: true, Component: HomePage },
      { path: "tentang", Component: AboutPage },
      { path: "produk", Component: ProductPage },
      { path: "produk/:category", Component: ProductPage },
      { path: "faq", Component: FaqPage },
      { path: "checkout", Component: CheckoutPage },
      { path: "login", element: <AccountPage key="login" mode="login" /> },
      { path: "daftar", element: <AccountPage key="register" mode="register" /> },
      { path: "lupa-password", element: <AccountPage key="forgot" mode="forgot" /> },
      { path: "reset-password", element: <AccountPage key="reset" mode="reset" /> },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);
