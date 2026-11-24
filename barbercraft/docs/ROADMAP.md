# BarberCraft Product & Engineering Roadmap

> **Aturan Baku:** Dokumen ini adalah satu-satunya sumber kebenaran (*single source of truth*) untuk penomoran dan urutan phase. Nomor phase tidak boleh diubah tanpa persetujuan tertulis pemilik proyek. Mulai setiap sesi pengembangan dengan membaca dokumen ini.

---

## Phase yang Sudah Selesai (Phase 1–22)

- **Phase 1–8:** Fondasi Next.js + Prisma + PostgreSQL, autentikasi Better Auth & peran (Owner/Capster/Admin), profil barbershop & capster, buat/lamar shift, terima/tolak pelamar, dan sistem desain UI datar (`#FFF9F0`, `#FFFFFF`, `#E6DFD3`, `#1B1B1B`, `#F26B21`, `#0F5C3A`, `#C0392B`, tanpa shadow/gradient/emoji, teks terpusat di `src/lib/copy.ts`).
- **Phase 9:** *State machine* shift & booking, validasi kuota & jadwal bentrok, pembatalan, serta cron *expire* & *auto-complete*.
- **Phase 10:** Sistem ulasan dua arah (owner ↔ capster) dengan jendela 14 hari dan agregasi rating.
- **Phase 11:** Notifikasi in-app (polling) beserta pembersihan notifikasi lama.
- **Phase 12:** Pencatatan ledger transaksi (*earning* & status pembayaran belum dibayar/lunas, tanpa pegang uang).
- **Phase 13:** Panel Admin (dashboard, penyelesaian laporan/sengketa, moderasi ulasan, suspend user, dan `AuditLog` *append-only*).
- **Phase 13b:** Direktori capster (`/owner/capster`) dengan filter & paginasi, profil publik capster & barbershop (`noindex`), toggle visibilitas, dan guard WhatsApp (`ACCEPTED` saja).
- **Phase 14:** Upload media aman (magic bytes, `sharp` resize + hapus EXIF, kuota & rate limit DB, sertifikat `PRIVATE`, moderasi admin, cron cleanup) serta peta Leaflet/OpenStreetMap dan urutkan shift terdekat (Haversine via POST).
- **Phase 15:** Penawaran kerja langsung (*Direct Shift Offer*, status `INVITED`), concurrency lock (`SELECT ... FOR UPDATE`), modal tawaran Owner, dan tab respon undangan Capster.
- **Phase 16:** Cron pengingat jadwal (`/api/cron/shift-reminders`) untuk pengingat otomatis H-24 jam, H-3 jam, dan H+2 jam ulasan dengan *idempotency timestamps* & filter akun suspend.
- **Phase 17:** Dashboard analitik performa (`/owner/analitik`, `/capster/analitik`, `/admin/analitik`) dengan `SimpleBarChart` datar, bucket 6 bulan WIB, dan ekspor CSV aman (anti-formula injection, batas 5.000 baris, rate limit, `AuditLog`).
- **Phase 18 (Lengkap — PWA Ringkas & Native Web Push VAPID):** `src/app/manifest.ts`, ikon PNG datar di `public/icons/`, halaman `/offline`, `public/sw.js` (isolasi cache aman + event `push` & `notificationclick`), `PwaInstallBanner.tsx`, model `PushSubscription`, endpoint `/api/push/subscribe` & `/unsubscribe`, dispatcher `web-push` dengan sanitasi nomor WA + auto-cleanup `404`/`410`/logout/suspend, dan toggle `PushNotificationToggle.tsx`.
- **Phase 19:** Verifikasi kehadiran shift (*Geo-Check-In* <= 150m tanpa simpan koordinat & PIN gerai 4 digit anti brute-force 5x), jendela H-30 menit s.d. `endAt`, integrasi cron `complete-shifts` (`SHIFT_CHECKIN_MISSING`), serta bukti kehadiran & `ADMIN_OVERRIDE` pada sengketa Admin.
- **Phase 20:** Kalender ketersediaan rutin (`availableDays`) & tanggal libur khusus (`blackoutDates` WIB) Capster, badge ketersediaan direktori & peringatan jadwal tawaran langsung, serta mode buat *bulk shift* multi-tanggal (2–14 tanggal atomik WIB) & CRUD `ShiftTemplate` terisolasi per barbershop.
- **Phase 21:** Skor keandalan deterministik (`recalculateCapsterReliability`, perlindungan *Mitra Baru* `< 3` shift, penalti `NO_SHOW` & batal mendadak `< 6` jam, bonus selesai & respons cepat `<= 60` menit) serta *Smart Matchmaking* ("Paling Cocok" 40% skill, 35% keandalan/rating, 25% jarak Haversine) pada feed Capster dan direktori Owner.
- **Phase 22:** Sistem Pembayaran Escrow & Auto-Payout (khusus QRIS, DANA, GoPay): model `PaymentOrder`, `PayoutRecord`, `WebhookEventLog`, `PaymentDriver` (`MockSandboxPaymentDriver` & `XenditPaymentDriver`), enkripsi AES-256-GCM nomor e-wallet Capster, webhook terverifikasi idempotent (`/api/webhooks/payment`), kedaluwarsa tagihan 2 jam pada cron `expire-shifts`, cron auto-payout (`/api/cron/process-payouts`) dengan masa sanggah 2 jam & *dispute freeze*, halaman `/owner/pembayaran/[bookingId]`, kartu akun pencairan DANA/GoPay, dan saldo tertahan Escrow di `/capster/dompet`.

---

## Urutan Eksekusi Berikutnya

`23`

---

### Phase 18: PWA Ringkas & Native Web Push Notifications (VAPID)

*Status: Bagian PWA Ringkas selesai (`340351f`). Tersisa: Integrasi Native Web Push Notifications (VAPID).*

*Tujuan: Memungkinkan Capster dan Owner memasang BarberCraft ke layar utama HP (Add to Home Screen) dan menerima notifikasi jadwal/tawaran langsung di lock screen tanpa biaya WhatsApp API.*

1. **Perubahan Skema Database (`prisma/schema.prisma`):**
   - Model baru `PushSubscription`:
     - `id String @id @default(cuid())`
     - `userId String` (relasi `onDelete: Cascade` ke `User`)
     - `endpoint String @unique`
     - `p256dh String`
     - `auth String`
     - `userAgent String?`
     - `createdAt DateTime @default(now())`
     - `lastUsedAt DateTime @default(now())`
   - Index `@@index([userId])`.
2. **Web App Manifest, Ikon & Service Worker Aman:** *(Sudah selesai di commit `340351f`; perlu tambahan event handler `push` & `notificationclick` di `public/sw.js`)*
   - Manifest (`src/app/manifest.ts`), ikon PNG (`public/icons/`), halaman `/offline`, `public/sw.js` (*Cache-First* hanya `/_next/static/*` & `/icons/*`, wajib *Network-Only* untuk `/api/*`, `/owner/*`, `/capster/*`, `/admin/*`, `/login`, `/register`, `?_rsc=`), header `no-cache` untuk `/sw.js`, dan bebas redirect auth guard.
3. **Integrasi Web Push (VAPID):**
   - Pasang library `web-push` dan konfigurasi `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, serta `VAPID_SUBJECT` di `.env`.
   - Endpoint `POST /api/push/subscribe` dan `DELETE /api/push/unsubscribe` (terautentikasi & terikat `userId`).
   - Hubungkan dispatcher Web Push ke helper pembuat notifikasi (Phase 11) dan cron pengingat (Phase 16).
   - **Pembersihan Otomatis:** Hapus record `PushSubscription` secara otomatis jika push server mengembalikan status `404` atau `410` (expired), atau saat pengguna logout / akun di-suspend Admin.
4. **UI & Pengujian (`tests/phase18.test.ts`):**
   - Komponen `PwaInstallBanner.tsx` (sudah selesai) + tombol toggle **"Notifikasi Push Perangkat Ini"** di menu akun/profil.
   - Uji validasi manifest, aturan isolasi cache di `sw.js`, proteksi RBAC endpoint subscribe, dan simulasi pengiriman Web Push beserta penghapusan token `410`.

---

### Phase 19: Verifikasi Kehadiran Shift (*Geo-Check-In* & PIN Gerai)

*Tujuan: Menyediakan bukti kehadiran objektif saat Capster tiba di barbershop untuk mencegah sengketa no-show atau pembayaran.*

1. **Perubahan Skema Database (`prisma/schema.prisma`):**
   - Enum baru `CheckInMethod`: `GEO`, `PIN`, `ADMIN_OVERRIDE`.
   - Pada model `Shift`: tambah `checkInPin String` (kode 4 digit acak yang dibuat otomatis saat shift dibuat).
   - Pada model `Booking`: tambah `checkedInAt DateTime?` dan `checkInMethod CheckInMethod?`.
2. **Logika Backend & Aturan Privasi:**
   - **Jendela Absensi:** Check-in hanya dapat dilakukan pada booking berstatus `ACCEPTED` mulai **30 menit sebelum `startAt`** hingga `endAt` berakhir.
   - **Metode 1 — Geofencing Tanpa Simpan Lokasi (`GEO`):**
     - Capster mengirim koordinat GPS saat menekan *"Absen Masuk di Lokasi"*.
     - Server menghitung jarak Haversine terhadap `BarberProfile.latitude` & `longitude` (batas maksimal **150 meter**).
     - Koordinat HP Capster **langsung dibuang di memori** setelah kalkulasi dan tidak pernah disimpan ke DB atau log (konsisten dengan Phase 14).
   - **Metode 2 — PIN Harian Gerai (`PIN`):**
     - Fallback jika GPS indoor tidak akurat atau toko belum mengisi pin peta.
     - Capster memasukkan 4 digit PIN yang ditunjukkan Owner di lokasi. Dilengkapi *rate limit* maksimal 5 kali salah input per booking untuk mencegah *brute force*.
   - **Integrasi Cron & Sengketa:**
     - Cron `/api/cron/complete-shifts` menandai booking `ACCEPTED` yang memiliki `checkedInAt != null` menjadi `COMPLETED` secara mulus. Jika `checkedInAt == null` setelah `endAt` lewat, sistem mengirim notifikasi konfirmasi ke Owner sebelum pencatatan selesai.
3. **UI & Pengujian (`tests/phase19.test.ts`):**
   - **Owner (`/owner/shift`):** Menampilkan kotak 4-digit **PIN Kehadiran Gerai** (hanya untuk shift yang memiliki booking `ACCEPTED`) dan badge status *"Sudah Check-In (JJ.MM WIB)"*.
   - **Capster (`/capster/lamaran` tab Diterima):** Tombol *"Absen Masuk Shift"* yang muncul mulai H-30 menit dengan pilihan GPS atau input PIN 4 digit.
   - **Admin (`/admin/laporan`):** Menampilkan stempel waktu `checkedInAt` dan metode absensi sebagai bukti utama saat menyelesaikan sengketa `NO_SHOW_DISPUTE`.
   - Uji validasi jendela H-30 menit, radius Haversine `<= 150m` vs `> 150m`, verifikasi PIN + blokir brute-force, serta tampilan bukti di panel Admin.

---

### Phase 20: Kalender Ketersediaan Capster & *Bulk Shift* Multi-Tanggal Owner

*Tujuan: Mempercepat operasional barbershop yang membutuhkan pengganti untuk paket beberapa hari sekaligus serta mencegah tawaran masuk di hari libur Capster.*

1. **Perubahan Skema Database (`prisma/schema.prisma`):**
   - Pada model `CapsterProfile`:
     - `availableDays Int[] @default([0, 1, 2, 3, 4, 5, 6])` (0 = Minggu s.d. 6 = Sabtu).
     - `blackoutDates String[] @default([])` (format tanggal WIB `YYYY-MM-DD`).
   - Model baru `ShiftTemplate`:
     - `id String @id @default(cuid())`
     - `shopId String` (relasi `onDelete: Cascade` ke `BarberProfile`)
     - `name String` (misal `"Shift Akhir Pekan"`)
     - `title String`, `startTime String`, `endTime String`, `capsterCount Int`, `payType PayType`, `payAmount Int`, `requiredSkills String[]`, `notes String?`
     - `createdAt DateTime @default(now())`
2. **Fitur Capster — Jadwal Rutin & Tanggal Libur:**
   - Di `/capster/profil`, Capster dapat mengatur hari aktif rutin dan menandai tanggal libur khusus (*blackout dates*) pada kalender.
   - **Integrasi Direktori & Tawaran (Phase 13b & 15):**
     - Kartu Capster di `/owner/capster` menampilkan indikator ketersediaan hari ini/tanggal terpilih.
     - Saat Owner memilih shift di modal **"Tawari Shift"** (`/owner/capster/[id]`), sistem menampilkan peringatan visual jika tanggal shift tersebut bertepatan dengan hari libur atau `blackoutDates` Capster.
3. **Fitur Owner — Buat Shift Multi-Tanggal & Template:**
   - Di `/owner/shift/baru`, Owner dapat memilih mode **Satu Tanggal** atau **Banyak Tanggal** (maksimal 14 tanggal sekaligus dalam satu batch).
   - Server Action `createBulkShiftsAction` memvalidasi seluruh tanggal dengan Zod dan mengeksekusi pembuatan *N* record `Shift` kanonis (`startAt`/`endAt` per hari dalam zona WIB) di dalam satu `$transaction` atomik.
   - Owner dapat menyimpan konfigurasi shift sebagai **Template Shift** dan memuatnya kembali dalam satu klik.
4. **Pengujian (`tests/phase20.test.ts`):**
   - Uji penyimpanan `availableDays` & `blackoutDates`, deteksi peringatan jadwal libur pada alur Phase 15, pembuatan *bulk shift* multi-tanggal atomik dalam WIB, serta CRUD template shift terisolasi per barbershop.

---

### Phase 21: Skor Keandalan (*Reliability Score*) & *Smart Matchmaking*

*Tujuan: Mengukur kedisiplinan nyata mitra capster (kehadiran dan kecepatan respons) serta menghadirkan pengurutan rekomendasi otomatis.*

1. **Perubahan Skema Database (`prisma/schema.prisma`):**
   - Pada model `CapsterProfile`:
     - `reliabilityScore Int @default(100)` (rentang 0–100)
     - `completedShiftsCount Int @default(0)`
     - `noShowCount Int @default(0)`
     - `lateCancelCount Int @default(0)`
     - `avgResponseMinutes Int?`
     - `metricsUpdatedAt DateTime?`
2. **Algoritma Skor Keandalan & Pembaruan Otomatis:**
   - Fungsi deterministik `recalculateCapsterReliability(capsterId)` dipanggil otomatis setiap terjadi perubahan status akhir booking (`COMPLETED`, `NO_SHOW`, `CANCELLED`, dan penerimaan tawaran `INVITED -> ACCEPTED`):
   - **Perlindungan Mitra Baru (*Cold-Start*):** Jika total riwayat shift (`completed + noShow + lateCancel`) masih `< 3`, UI menampilkan label **"Mitra Baru"** (selaras dengan aturan minimal 3 ulasan di Phase 13b).
   - **Formula Skor:** Nilai dasar `100`, dikurangi `15` poin per `NO_SHOW`, dikurangi `8` poin per pembatalan mendadak oleh capster (`< 6 jam` sebelum `startAt`), ditambah `2` poin per shift `COMPLETED` (maksimal `100`), dan bonus `+3` poin jika rata-rata respons tawaran `<= 60 menit`.
3. **Smart Matchmaking Ranking:**
   - Tambahkan opsi pengurutan **"Paling Cocok"** di feed shift Capster (`/capster`) dan direktori Capster (`/owner/capster`).
   - Skor kecocokan dihitung dari bobot gabungan: kecocokan *skill* (`40%`), skor keandalan & rating (`35%`), serta kedekatan jarak Haversine (`25%`).
4. **Pengujian (`tests/phase21.test.ts`):**
   - Uji akurasi perhitungan penalti `NO_SHOW` dan batal mendadak, status `"Mitra Baru"` untuk `< 3` shift, serta urutan hasil pencarian mode `"Paling Cocok"`.

---

### Phase 22: Sistem Pembayaran Escrow & Auto-Payout (QRIS, DANA, GoPay)

*Tujuan: Mengamankan transaksi shift secara langsung di dalam website menggunakan kanal pembayaran populer Indonesia (hanya QRIS, DANA, dan GoPay) dengan mekanisme escrow dan pencairan otomatis.*

1. **Perubahan Skema Database (`prisma/schema.prisma`):**
   - Enum baru:
     - `PaymentChannel`: `QRIS`, `DANA`, `GOPAY`
     - `PayoutChannel`: `DANA`, `GOPAY`
     - `PaymentOrderStatus`: `PENDING`, `PAID`, `EXPIRED`, `REFUNDED`
     - `PayoutStatus`: `PROCESSING`, `SUCCEEDED`, `FAILED`
   - Tambah status `AWAITING_PAYMENT` pada `BookingStatus` dan `ESCROWED` pada `TransactionStatus`.
   - Pada `CapsterProfile`: tambah `payoutChannel PayoutChannel?`, `payoutPhoneEncrypted String?`, `payoutPhoneLast4 String?`, dan `payoutAccountName String?`.
   - Model baru `PaymentOrder`: `id`, `bookingId @unique`, `externalId @unique`, `provider`, `channel PaymentChannel`, `shiftAmount Int`, `platformFee Int`, `totalAmount Int`, `status PaymentOrderStatus`, `qrString String?`, `checkoutUrl String?`, `paidAt DateTime?`, `expiresAt DateTime`, `createdAt`.
   - Model baru `PayoutRecord`: `id`, `transactionId @unique`, `externalId @unique`, `channel PayoutChannel`, `amount Int`, `status PayoutStatus`, `processedAt DateTime?`, `failureReason String?`.
   - Model baru `WebhookEventLog`: `id`, `provider`, `eventId @unique`, `eventType`, `processedAt` (untuk idempotensi webhook).
2. **Arsitektur `PaymentDriver` & Alur Escrow:**
   - Buat antarmuka `PaymentDriver` dengan dua implementasi: `MockSandboxPaymentDriver` (untuk development & `npm test`) dan `XenditPaymentDriver` (mengunci kanal masuk hanya ke `["QRIS", "DANA", "GOPAY"]` dan kanal keluar ke `DANA` / `GOPAY`).
   - **Tahap 1 — Pembayaran Masuk Owner (Escrow):**
     - Saat Owner menyetujui pelamar (atau Capster menerima tawaran `INVITED`), status booking menjadi `AWAITING_PAYMENT` dengan batas waktu bayar **2 jam** (`expiresAt`).
     - Owner memilih metode **QRIS** (menampilkan kode QR langsung di halaman), **DANA**, atau **GoPay** dengan rincian `Tarif Shift + Biaya Layanan Platform`.
     - Jika tidak dibayar hingga `expiresAt`, cron `expire-shifts` otomatis membatalkan booking dan membuka kembali kuota kursi shift.
   - **Tahap 2 — Webhook Terverifikasi:**
     - Endpoint `POST /api/webhooks/payment` memverifikasi token/signature gateway, mengecek `WebhookEventLog` agar kebal terhadap pengiriman ulang (*replay*), mengubah `PaymentOrder` menjadi `PAID`, mengubah booking menjadi `ACCEPTED` (membuka kontak WhatsApp sesuai Phase 13b), dan mencatat `Transaction` berstatus `ESCROWED`.
   - **Tahap 3 — Pencairan Otomatis (*Auto-Disbursement*):**
     - Setelah shift selesai (`COMPLETED`) dan melewati masa sanggah **2 jam** tanpa laporan sengketa aktif (`Report` Phase 13), cron `/api/cron/process-payouts` mencairkan dana bersih ke akun **DANA** atau **GoPay** Capster.
     - Jika ada sengketa aktif pada booking tersebut, pencairan otomatis ditahan (*freeze*) hingga Admin memutuskan penyelesaian di panel moderasi.
3. **UI & Pengujian (`tests/phase22.test.ts`):**
   - Pengaturan akun pencairan **DANA / GoPay** di `/capster/profil` (nomor HP dienkripsi di server, ditampilkan tersamar `0812****7890`).
   - Halaman pembayaran datar Owner (`/owner/pembayaran/[bookingId]`) dan rincian saldo tertahan (*Escrow*) vs cair di `/capster/dompet`.
   - Uji pembatasan ketat hanya kanal `QRIS`, `DANA`, `GoPay`, penolakan signature webhook tidak valid, idempotensi webhook duplikat, pembatalan otomatis tagihan kedaluwarsa, serta penahanan payout saat ada sengketa Admin.

---

### Phase 23: Deployment Produksi Coolify, Cloudflare R2, Email, Sentry & Hardening Akhir

*Tujuan: Mempersiapkan aplikasi agar siap tayang di VPS menggunakan Coolify dengan penyimpanan objek eksternal, email transaksional, pemantauan error, dan standar keamanan produksi.*

1. **Adapter Infrastruktur Produksi:**
   - **Cloudflare R2 (`src/server/storage/r2.ts`):** Mengimplementasikan antarmuka `StorageDriver` (Phase 14) menggunakan `@aws-sdk/client-s3` untuk menyimpan seluruh media (`AVATAR`, `PORTFOLIO`, `CERTIFICATE`, `SHOP_PHOTO`) secara persisten di luar container Docker.
   - **Email Transaksional:** Integrasi Resend / SMTP (`nodemailer`) untuk pengiriman email verifikasi dan reset kata sandi pada Better Auth.
   - **Observability (`@sentry/nextjs`):** Konfigurasi error tracking client & server dengan fungsi `beforeSend` yang menyaring data sensitif (header `Authorization`, cookie sesi, nomor HP/rekening, dan koordinat GPS).
2. **Konfigurasi Docker, Healthcheck & Coolify:**
   - Aktifkan `output: 'standalone'` di `next.config.ts` dan tambahkan *security headers* produksi (`Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`).
   - Buat `Dockerfile` multi-stage yang ringan dengan user non-root (`nextjs`), dukungan native `sharp`, serta script startup yang menjalankan `npx prisma migrate deploy` sebelum menyalakan server Node.js.
   - Buat endpoint `GET /api/health` yang memeriksa koneksi database PostgreSQL (`SELECT 1`) untuk mendukung *zero-downtime deployment* Traefik di Coolify.
   - Susun panduan konfigurasi lengkap di `docs/DEPLOY_COOLIFY.md` beserta daftar perintah **Scheduled Tasks** Coolify untuk kelima endpoint cron (`/api/cron/expire-shifts`, `/api/cron/complete-shifts`, `/api/cron/shift-reminders`, `/api/cron/cleanup-media`, dan `/api/cron/process-payouts`).
3. **Validasi Rilis Akhir:**
   - Menjalankan seluruh rangkaian pengujian terintegrasi dari Phase 1 hingga Phase 23, `npx tsc --noEmit`, `npm run lint`, serta simulasi build container produksi hingga 0 error.
