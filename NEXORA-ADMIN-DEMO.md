# NEXORA Admin — simulasi frontend

- Salin `.env.example` menjadi `.env.local` dan jalankan aplikasi dengan `VITE_USE_MOCK=true` untuk memakai akun serta data demo. Kredensial contoh `dashboard@nexora.test` / `NexoraDemo123!` hanya untuk simulasi, bukan produksi.
- Admin dan pelanggan menggunakan form login yang sama di `/login`. Akun demo admin diarahkan ke dashboard; akun demo pelanggan tidak mendapat akses admin. Registrasi publik hanya membuat akun pelanggan.
- Data contoh hanya berlaku pada tab browser saat ini. Jangan masukkan kredensial atau data pribadi dan jangan melakukan transfer. Di mode API, pembuatan akun, login, reset kata sandi, keranjang, dan pesanan menggunakan API Express.
- Total di mode mock hanyalah estimasi UI. Pengiriman bukti hanya menghasilkan status simulasi menunggu verifikasi; mock tidak dapat membuktikan dana masuk. Status pembayaran produksi harus ditentukan backend setelah admin memeriksa dana.
- Dashboard admin, halaman Finance, QRIS, dan ekspor Excel dipertahankan. Nilai dashboard dan laporan yang belum dilayani API tetap merupakan data contoh, bukan catatan transaksi produksi.

## Pemisahan modul

- `src/services/apiClient.ts`: kontrak Express, pemilih API/mock, dan pemanggilan endpoint.
- `src/services/sessionStorage.ts`: akses penyimpanan sesi demo yang hanya aktif saat `VITE_USE_MOCK=true`.
- `src/app/admin/data.ts`, `store.ts`, dan `auth.ts`: seed serta alur simulasi dashboard dan akun.
- `src/app/admin/model.ts`: perhitungan untuk laporan data contoh; `excel.ts`: ekspor `.xlsx` di browser.
- `src/app/admin/Admin.tsx`, `Overview.tsx`, `Manage.tsx`, dan `ui.tsx`: komponen halaman/admin yang tetap berbasis React.

Proteksi rute di browser hanya untuk pengalaman pengguna. Produksi harus memeriksa role dan kepemilikan data pada setiap endpoint server.
