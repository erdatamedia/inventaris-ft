# Sistem Inventaris Fakultas Teknik

Aplikasi monitoring inventaris untuk Fakultas Teknik. Tahap awal (MVP) dijalankan di Divisi **IT** dan **Dokumentasi & Publikasi**, dengan alur ajuan maintenance/upgrade yang disampaikan ke **Wakil Dekan 2 (WD2)** dalam bentuk surat ajuan resmi. Ke depan akan diperluas ke seluruh fakultas/prodi.

## Stack

- Next.js 15 (App Router) + React 19
- API: Hono (`/api/*`), dijalankan lewat route catch-all Next.js
- Database: SQLite (`better-sqlite3`) via Drizzle ORM
- UI: Tailwind CSS v4 + shadcn/ui (Radix)
- Auth: sesi cookie custom (HMAC-signed), password di-hash dengan scrypt (`node:crypto`, tanpa dependency tambahan)

## Peran pengguna

| Peran | Divisi | Akses |
|---|---|---|
| `admin` | terikat 1 divisi (mis. IT) | CRUD inventaris & tiket maintenance/upgrade divisinya, membuat & mengajukan surat ajuan ke WD2 |
| `wd2` | lintas divisi | Melihat seluruh data (read-only) di semua divisi, menyetujui/menolak ajuan yang masuk |

## Alur kerja utama

1. Admin divisi mencatat inventaris & membuat tiket **Maintenance**/**Upgrade** saat ada barang yang perlu ditindaklanjuti.
2. Admin membundel tiket-tiket tersebut menjadi **Ajuan** (draft), lalu mengajukannya ke WD2.
3. Ajuan otomatis mendapat nomor surat (`AJU/{kode-divisi}/{tahun}/{urut}`) dan bisa dicetak sebagai surat resmi di `/proposals/[id]/print` (siap print/simpan PDF dari browser).
4. WD2 login, melihat semua ajuan yang masuk, dan memutuskan **Setuju**/**Tolak** beserta catatan.
5. Keputusan WD2 otomatis tercermin di surat cetak (status, catatan, tanggal keputusan).

## Routing publik vs staf

Domain ini **publik** (mis. `inventaris.ftunisma.online`), jadi halaman **root `/` adalah landing page katalog**, bukan login — siapa saja yang membuka domain langsung melihat katalog inventaris, bukan diarahkan ke form login. Staf masuk lewat link "Staf" di header/footer landing (mengarah ke `/login`), lalu sesudah login baru masuk ke area dashboard (`/dashboard`, dst).

- **`/`** (publik, tanpa login) — landing page + katalog informasi barang untuk umum, field aman saja (tanpa harga). Bisa dicari & difilter per divisi. `/katalog` diarahkan (redirect) ke sini.
- **`/katalog/[itemCode]`** (publik) — halaman detail satu barang, inilah yang dituju oleh QR code pada label fisik.
- **`/login`** — form login staf (admin divisi / WD2).
- **`/catalog`** (perlu login) — katalog visual internal untuk admin & WD2, dikelompokkan per divisi, termasuk harga/qty. Untuk admin, hanya menampilkan divisinya sendiri; WD2 melihat semua divisi. (Beda dengan `/katalog` publik — perhatikan namanya mirip tapi dua halaman berbeda.)
- **Cetak label**: di halaman Inventory (admin), tombol **Label** pada tiap baris membuka `/items/[id]/label/print` — berisi QR code (mengarah ke halaman detail publik) + info barang, siap ditempel di barang fisik setelah dicetak/print.
- **Foto barang**: di modal Edit Item (halaman Inventory), admin bisa upload/hapus foto barang (JPG/PNG/WEBP, maks 5MB). Foto di-resize/dikompresi di browser (maks 1280px, JPEG kualitas 0.82) sebelum diupload, lalu disimpan di `public/uploads/inventory/` (di-gitignore) dan otomatis tampil di tabel Inventory, Katalog internal, Katalog publik, dan halaman detail publik.
- **Sembunyikan dari katalog publik**: checkbox "Tampilkan di katalog publik" di modal Tambah/Edit Item (`inventory.isPublic`, default aktif). Barang yang di-nonaktifkan tidak muncul di `/katalog` maupun endpoint publik sama sekali (404 walau diakses via URL langsung) — berguna untuk aset sensitif (mis. server) yang tak perlu diketahui umum.

## Notifikasi

Bell di topbar (plus badge angka di menu **Ajuan**) menampilkan sinyal yang relevan per peran, tanpa perlu setup email/push:
- **WD2** diberi tahu saat ada ajuan berstatus `SUBMITTED` yang belum dilihat.
- **Admin pembuat ajuan** diberi tahu saat WD2 sudah memutuskan (`APPROVED`/`REJECTED`) ajuannya.

Status "sudah dilihat" tersimpan di kolom `wd2SeenAt` / `creatorSeenAt` pada tabel `proposals`, ditandai otomatis saat notifikasi dibuka.

## Monitoring

Halaman **Monitoring** menampilkan kartu **Status Barang Terkini** (status terbaru per barang, warna UP/DOWN/WARN) di atas riwayat log lengkap. Barang berstatus `DOWN`/`WARN` punya tombol **Buat Tiket** yang langsung membuka form tiket Maintenance dengan barang tersebut sudah terpilih.

## Manajemen pengguna & password

- **WD2** punya halaman **Pengguna** (`/users`) untuk membuat akun admin divisi baru (mis. saat prodi lain mulai memakai sistem ini) dan mereset password admin yang lupa.
- Semua peran bisa ganti password sendiri lewat ikon kunci di topbar (`Ganti Password`, perlu password saat ini).

## Menjalankan secara lokal

```bash
npm install
npm run db:push    # sinkronkan skema Drizzle ke SQLite
npm run db:seed    # buat user default & contoh data
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000) — akan diarahkan ke halaman login.

### Akun default (dari `npm run db:seed`)

| Username | Password | Peran |
|---|---|---|
| `admin_it` | `admin123` | Admin Divisi IT |
| `admin_dokpub` | `admin123` | Admin Divisi Dokumentasi & Publikasi |
| `wd2` | `wd2123` | Wakil Dekan 2 Fakultas Teknik |

**Ganti password default & `AUTH_SECRET` di `.env.local` sebelum dipakai di luar lingkungan development.** Jika `AUTH_SECRET` belum diset saat `NODE_ENV=production`, aplikasi akan mencetak peringatan di log server.

## Keamanan

- **Rate limit login**: setelah 5 kali gagal berturut-turut untuk satu username (dalam 15 menit), akun tersebut dikunci sementara selama 15 menit — mencegah brute-force password. Berlaku juga untuk password yang benar selama masih terkunci.
- Sesi memakai cookie HTTP-only, ditandatangani HMAC-SHA256, `SameSite=Lax`.
- Mobile-responsive: sidebar dashboard menjadi drawer di layar sempit (tombol hamburger di topbar); halaman katalog publik (target scan QR) dioptimalkan untuk HP.
- Semua endpoint data (`inventory`, `tickets`, `monitor_logs`, `proposals`) dibatasi per divisi secara konsisten untuk admin — termasuk `GET /inventory/items/:id` dan `GET/POST /monitor/logs` yang sempat luput saat pertama dibuat.
- `data/*.db` (database SQLite berisi hash password asli) di-gitignore — jangan pernah commit file ini ke repository.
- Security headers dasar (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`) diset lewat `next.config.ts` untuk semua route.
- Dependency production (`next`, `hono`, `drizzle-orm`, `postcss`) rutin di-cek dengan `npm audit`; per commit ini semuanya di versi terbaru yang sudah menambal celah kritis (termasuk RCE di Next.js yang sempat ada di 15.5.4). Sisa temuan `npm audit` hanya menyangkut tool development (`drizzle-kit`, `eslint`, `@tailwindcss/oxide`) yang tidak ikut berjalan di production. **Catatan lingkungan**: `npm install`/`npm audit fix` polos bisa hang di langkah audit-otomatis akhir — pakai flag `--no-audit --no-fund` kalau itu terjadi.
- Cookie sesi otomatis diberi flag `Secure` saat `NODE_ENV=production` (aktif otomatis lewat `next start`), sehingga hanya dikirim lewat HTTPS.

## Deploy ke VPS (domain sendiri)

1. **Clone & install** di VPS:
   ```bash
   git clone git@github.com:erdatamedia/inventaris-ft.git
   cd inventaris-ft
   npm install --no-audit --no-fund   # lihat catatan di atas soal npm install yang hang
   ```
2. **Buat `.env.local` baru langsung di server** (jangan copy dari mesin development — isinya beda untuk production):
   ```bash
   # JANGAN set NEXT_PUBLIC_BASE_URL ke localhost — kosongkan saja baris ini
   # supaya app otomatis pakai domain asli dari request (dipakai untuk link QR code & surat ajuan).
   # Isi hanya kalau domain akhirnya BUKAN https://inventaris.ftunisma.online:
   # NEXT_PUBLIC_BASE_URL=https://inventaris.ftunisma.online

   SQLITE_PATH=./data/app.db
   AUTH_SECRET=<ganti dengan string acak panjang, generate mis. `openssl rand -base64 48`>
   NODE_ENV=production
   ```
3. **Siapkan database**:
   ```bash
   npm run db:push     # sudah pakai --force, aman untuk database kosong
   npm run db:seed     # buat akun awal — SEGERA ganti semua password default lewat menu "Ganti Password"/"Reset Password" setelah login pertama kali
   ```
4. **Build & jalankan**:
   ```bash
   npm run build
   npm run start        # atau jalankan lewat pm2 / systemd supaya tetap hidup setelah SSH ditutup
   ```
5. Arahkan reverse proxy (nginx/caddy) di VPS ke port aplikasi (default 3000) untuk domain `inventaris.ftunisma.online`, dengan SSL aktif (Let's Encrypt/Caddy otomatis) — cookie sesi produksi butuh HTTPS agar flag `Secure` di atas berfungsi.
6. Folder `data/` (database) dan `public/uploads/` (foto barang) dibuat otomatis saat pertama kali jalan, tapi **tidak ikut ter-backup lewat git** — pastikan ada backup rutin terpisah untuk `data/app.db` dan `public/uploads/`, karena keduanya berisi data nyata yang tidak ada salinannya di repository.

## Struktur data inti

- `inventory` — barang per divisi (kode, kondisi, qty, harga, lokasi, `isPublic`)
- `tickets` — tiket maintenance/upgrade per barang, terhubung ke `proposals` saat sudah diajukan
- `proposals` — surat ajuan ke WD2 (nomor surat, status DRAFT/SUBMITTED/APPROVED/REJECTED, catatan keputusan, `wd2SeenAt`/`creatorSeenAt` untuk notifikasi)
- `users` — akun admin divisi & WD2
- `monitor_logs` — log status monitoring per barang
