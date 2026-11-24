# BarberCraft Product & Engineering Roadmap

> **Aturan Baku:** Dokumen ini adalah satu-satunya sumber kebenaran (*single source of truth*) untuk penomoran dan urutan phase. Nomor phase tidak boleh diubah tanpa persetujuan tertulis pemilik proyek. Mulai setiap sesi pengembangan dengan membaca dokumen ini.

---

## Phase yang Sudah Selesai (Phase 1–14)

- **Phase 1–8:** Fondasi Next.js + Prisma + PostgreSQL, autentikasi Better Auth & peran (Owner/Capster/Admin), profil barbershop & capster, buat/lamar shift, terima/tolak pelamar, dan sistem desain UI (`#FFF9F0`).
- **Phase 9:** *State machine* shift & booking, validasi kuota & jadwal bentrok, pembatalan, serta cron *expire* & *auto-complete*.
- **Phase 10:** Sistem ulasan dua arah (owner ↔ capster) dengan jendela 14 hari dan agregasi rating.
- **Phase 11:** Notifikasi in-app (polling) beserta pembersihan notifikasi lama.
- **Phase 12:** Pencatatan ledger transaksi (*earning* & status pembayaran belum dibayar/lunas, tanpa pegang uang).
- **Phase 13:** Panel Admin (dashboard, penyelesaian laporan/sengketa, moderasi ulasan, suspend user, dan `AuditLog` *append-only*).
- **Phase 13b:** Direktori capster (`/owner/capster`) dengan filter & paginasi, profil publik capster & barbershop (`noindex`), toggle visibilitas, dan guard WhatsApp (`ACCEPTED` saja).
- **Phase 14:** Upload media aman (magic bytes, `sharp` resize + hapus EXIF, kuota & rate limit DB, sertifikat `PRIVATE`, moderasi admin, cron cleanup) serta peta Leaflet/OpenStreetMap dan urutkan shift terdekat (Haversine via POST).

---

## Urutan Eksekusi Berikutnya

`19a` → `15` → `16` → `17` → `18` → `19b`

### Phase 19a — Dasar Deploy & Staging
- **Tujuan:** Menyiapkan infrastruktur staging/produksi awal yang aman di Coolify agar setiap fitur berikutnya langsung teruji di lingkungan nyata.
- **Cakupan:**
  - Driver penyimpanan S3-compatible (Cloudflare R2) pada antarmuka `StorageDriver`.
  - PostgreSQL hosted/Coolify dengan backup otomatis terjadwal.
  - Manajemen rahasia (*secrets*) dan variabel lingkungan produksi/staging.
  - Penjadwal cron untuk seluruh endpoint cron (`/api/cron/expire-shifts`, `/api/cron/complete-shifts`, `/api/cron/cleanup-media`).
  - CI GitHub (`lint`, `tsc --noEmit`, `test`, `build`).
  - Integrasi error tracking **Sentry**.
  - Batas laju (*rate limit*) berbasis database untuk endpoint sensitif.
  - Role database PostgreSQL non-superuser untuk aplikasi.
  - Fitur **Lupa Password** dan **Verifikasi Email**.
  - Halaman **Syarat Penggunaan** dan **Kebijakan Privasi**.
  - Pembersihan kolom lama `User.password` yang tidak lagi dipakai.
- **Dependensi:** Phase 14 selesai.
- **Keputusan yang Ditunggu:**
  1. Pilihan penyedia email transaksional (mis. Resend, Postmark, atau SMTP lain) untuk verifikasi email & lupa password.
  2. Lokasi/provider penyimpanan S3-compatible (Cloudflare R2 atau MinIO di Coolify).
  3. Domain staging/produksi dan akun Sentry.

### Phase 15 — Penawaran Kerja Langsung (*Direct Shift Offer*)
- **Tujuan:** Memungkinkan owner mengundang capster secara langsung dari direktori (`/owner/capster` atau `/owner/capster/[id]`) dengan status booking `INVITED`, yang dapat diterima (`ACCEPTED`) atau ditolak capster.
- **Dependensi:** Phase 19a selesai (berjalan di lingkungan staging).
- **Keputusan yang Ditunggu:** Apakah tawaran langsung dapat dibuat dari shift yang sudah ada saja, atau juga membuat shift baru sekaligus saat menawari.

### Phase 16 — Pengingat Jadwal
- **Tujuan:** Menambahkan pengingat otomatis (mis. H-1 dan 3 jam sebelum shift) melalui cron ke notifikasi in-app. Tetap menggunakan mekanisme polling dari Phase 11 (tanpa WebSocket).
- **Dependensi:** Phase 15 & penjadwal cron dari Phase 19a.
- **Keputusan yang Ditunggu:** Waktu pengingat yang diinginkan (mis. H-1 dan 3 jam sebelum mulai shift).

### Phase 17 — Analitik & Rekapitulasi
- **Tujuan:** Dashboard analitik performa untuk Owner (pengeluaran & kebutuhan shift), Capster (histori pendapatan & jam kerja), dan Admin (metrik pertumbuhan platform + ekspor CSV/PDF).
- **Dependensi:** Phase 12, 13, dan 16.
- **Keputusan yang Ditunggu:** Format ekspor laporan yang diprioritaskan (CSV saja atau perlu PDF).

### Phase 18 — PWA Ringkas
- **Tujuan:** Menjadikan aplikasi dapat dipasang di layar utama HP (*installable*) dengan `manifest.json` dan ikon aplikasi yang sesuai sistem desain.
- **Dependensi:** Phase 17.
- **Keputusan yang Ditunggu:** Aset logo/ikon final aplikasi.

### Phase 19b — Hardening Akhir
- **Tujuan:** Audit keamanan menyeluruh sebelum peluncuran publik penuh (pengetatan header CSP/HSTS, uji beban/rate-limit, verifikasi backup-restore, dan checklist go-live).
- **Dependensi:** Phase 15–18 selesai.
- **Keputusan yang Ditunggu:** Jadwal target peluncuran publik (*go-live*).

