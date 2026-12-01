# Panduan Deploy Produksi ke Coolify (Raapid Barbershop)

Panduan ringkas untuk men-deploy aplikasi **Raapid Barbershop** berbasis `Dockerfile` (*Next.js 16 Standalone + PostgreSQL + Persistent Storage*) di Coolify.

---

## 1. Konfigurasi Build & Port di Coolify
1. **Build Pack:** Pilih **Dockerfile** (menggunakan `Dockerfile` di root direktori project).
2. **Exposed Port:** `3000`.
3. **Health Check:** Coolify akan otomatis mendeteksi `HEALTHCHECK` menuju `GET /api/health` (mengembalikan HTTP `200` saat PostgreSQL terhubung dan `503` jika terputus).

---

## 2. Daftar Environment Variables Wajib
Salin dan sesuaikan nilai berikut pada menu **Environment Variables** di Coolify (lihat juga `.env.example`):

| Variabel | Wajib | Nilai / Keterangan |
| :--- | :--- | :--- |
| `NODE_ENV` | Ya | `production` |
| `DATABASE_URL` | Ya | Connection string PostgreSQL produksi (`postgresql://user:pass@host:5432/db?schema=public`) |
| `BETTER_AUTH_SECRET` | Ya | String acak min. 32 karakter (`openssl rand -base64 32`) |
| `BETTER_AUTH_URL` | Ya | URL publik domain/subdomain aplikasi (mis. `https://barber.domainkamu.co.id`) |
| `CRON_SECRET` | Ya | Token acak rahasia untuk header `Authorization: Bearer <CRON_SECRET>` (`openssl rand -hex 24`) |
| `PAYOUT_ENCRYPTION_KEY` | Ya | Kunci enkripsi AES-256 (`openssl rand -hex 32`) |
| `ESCROW_ENABLED` | Ya | `false` (mode Direct Payroll Raapid Barbershop tanpa Xendit) |
| `PLATFORM_FEE_PERCENT` | Ya | `0` (0% potongan platform) |
| `ALLOW_COUNTER_OFFER` | Opsional | `false` (mengunci tarif shift agar paten) |
| `PAYMENT_DRIVER` | Opsional | `sandbox` (atau `xendit` hanya jika `ESCROW_ENABLED="true"`) |
| `XENDIT_SECRET_KEY` | Bersyarat | **Hanya wajib** jika `ESCROW_ENABLED="true"` |
| `XENDIT_WEBHOOK_TOKEN` | Bersyarat | **Hanya wajib** jika `ESCROW_ENABLED="true"` |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Opsional | Untuk notifikasi Web Push PWA |

---

## 3. Persistent Volume Storage (`/app/storage`)
Media avatar, portofolio, sertifikat, KTP KYC, dan bukti transfer payroll (`PAYMENT_PROOF`) disimpan di `/app/storage`.

Pada menu **Storages -> Add Persistent Volume** di Coolify:
- **Name:** `raapid-media-storage`
- **Destination Path:** `/app/storage`

Image Docker sudah membuat folder `/app/storage` dengan kepemilikan user non-root `nextjs` (`UID 1001`) sehingga aman dari error `EACCES`.

---

## 4. Migrasi & Pembuatan Akun Awal (Owner / Admin Raapid)
Setiap kali container dijalankan, `CMD` otomatis mengeksekusi `npx prisma migrate deploy` sebelum `node server.js`.

Karena pendaftaran publik dikunci khusus untuk **Capster** (dan `prisma/seed.ts` memblokir eksekusi di `NODE_ENV=production`), akun **Admin (HR/Finance)** dan **Owner (Pengelola Cabang Raapid)** dibuat langsung dari database atau script CLI:

1. **Buat Akun Admin:**
   Daftar dulu sebagai pengguna biasa di `/register` atau jalankan script berikut menggunakan `npx tsx`:
   ```bash
   ADMIN_PASSWORD="kata-sandi-kuat-min-8-karakter" npx tsx scripts/create-admin.ts admin@raapidbarbershop.id "HR Admin Raapid"
   ```
2. **Buat / Promosikan Akun Owner (Pengelola Cabang):**
   Setelah akun dibuat atau didaftarkan, perbarui `role = 'OWNER'` pada tabel `"User"` dan buat baris profil cabang di tabel `"BarberProfile"` melalui SQL/Prisma Studio.

---

## 5. Jadwal 5 Scheduled Tasks (Cron Jobs) di Coolify
Buka menu **Scheduled Tasks** pada aplikasi di Coolify dan buat 5 task berikut menggunakan header otorisasi `CRON_SECRET`:

| Nama Task | Ekspresi Cron | Perintah |
| :--- | :--- | :--- |
| **Auto-Confirm Payroll 48 Jam** | `*/15 * * * *` | `curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/process-payouts` |
| **Tutup Shift Kadaluarsa** | `*/10 * * * *` | `curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/expire-shifts` |
| **Selesaikan Shift Otomatis** | `*/15 * * * *` | `curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/complete-shifts` |
| **Pengingat Shift (24j & 3j)** | `*/15 * * * *` | `curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/shift-reminders` |
| **Pembersihan Media Yatim** | `0 3 * * *` | `curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/cleanup-media` |
